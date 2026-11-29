import { DRIVER_STATUSES } from '@taxi/shared';
import { z } from 'zod';
import { env } from '@/config/env';
import { notifyClientAboutRide } from '@/modules/client/client-ride-notifications';
import { dispatchAutoAssignmentService } from '@/modules/dispatch/application/services/auto-assignment.service';
import { createUpdateRideStatusUseCase } from '@/modules/rides/application/use-cases/update-ride-status.use-case';
import { rideOfferReassignmentService } from '@/modules/rides/application/services/ride-offer-reassignment.service';
import { rideRepositoryAdapter } from '@/modules/rides/infrastructure/repositories/rides.repository.adapter';
import { rideWriteTransactionAdapter } from '@/modules/rides/infrastructure/repositories/ride-write.transaction';
import { trackingService } from '@/modules/tracking/tracking.service';
import { driverLocationsRepository } from '@/repositories/driver-locations.repository';
import { driversRepository } from '@/repositories/drivers.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import { webPushService } from '@/services/web-push.service';
import { ConflictError, ForbiddenError } from '@/shared/domain/domain.error';
import { logger } from '@/utils/logger';
import { driverLocationGateway } from '@/websocket/driver-location.gateway';
import { rideGateway } from '@/websocket/ride.gateway';

const selfManagedAvailabilitySchema = z.object({
  status: z.enum(DRIVER_STATUSES).refine((status) => status === 'DISPONIBIL' || status === 'OFFLINE', {
    message: 'Șoferul poate seta doar statusurile DISPONIBIL sau OFFLINE.',
  }),
});

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
  expirationTime: z.number().int().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const deletePushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
});

const driverLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().finite().optional(),
  speedKmh: z.number().finite().optional(),
  accuracyM: z.number().finite().optional(),
  timestamp: z.string().datetime().optional(),
});

const driverLocationBatchSchema = z
  .array(driverLocationSchema)
  .min(1, 'Trimite cel puțin o locație pentru sincronizare.')
  .max(500, 'Batch-ul de locații este prea mare.');

const updateRideStatusUseCase = createUpdateRideStatusUseCase({
  rideRepository: rideRepositoryAdapter,
  rideWriter: rideWriteTransactionAdapter,
});

const unwrap = <T>(result: { ok: boolean; value?: T; error?: Error }) => {
  if (!result.ok) {
    throw result.error;
  }

  return result.value as T;
};

const getOfferExpiresAt = (assignedAt?: string) =>
  assignedAt ? new Date(new Date(assignedAt).getTime() + env.DRIVER_RIDE_OFFER_TIMEOUT_MS).toISOString() : undefined;

const getDriverProfileOrThrow = async (userId: string) => {
  const driver = await driversRepository.findByUserId(userId);

  if (!driver) {
    throw new ForbiddenError('Utilizatorul autentificat nu are profil de șofer.', 'DRIVER_PROFILE_MISSING');
  }

  return driver;
};

const getDriverRideOrThrow = async (userId: string, rideId: string) => {
  const [driver, ride] = await Promise.all([getDriverProfileOrThrow(userId), ridesRepository.findById(rideId)]);

  if (!ride) {
    throw new ConflictError('Cursa nu mai este disponibilă.', 'DRIVER_RIDE_NOT_AVAILABLE');
  }

  if (ride.driverId !== driver.id) {
    throw new ForbiddenError('Cursa nu este alocată șoferului curent.', 'DRIVER_RIDE_FORBIDDEN');
  }

  return { driver, ride };
};

const toRecordedAt = (timestamp?: string) => (timestamp ? new Date(timestamp) : new Date());

const emitDriverLocationUpdate = async (
  driverId: string,
  payload: {
    lat: number;
    lng: number;
    heading?: number;
  }
) => {
  const rideId = await trackingService.findTrackedRideIdByDriverId(driverId);

  driverLocationGateway.emitUpdated({
    driverId,
    rideId,
    lat: payload.lat,
    lng: payload.lng,
    heading: payload.heading,
  });
};

export const driverAppService = {
  selfManagedAvailabilitySchema,

  async getDriverProfile(userId: string) {
    return getDriverProfileOrThrow(userId);
  },

  async getActiveRide(userId: string) {
    const driver = await getDriverProfileOrThrow(userId);
    const ride = await ridesRepository.findActiveByDriverId(driver.id);

    return {
      ride,
      offerExpiresAt: ride?.status === 'ASSIGNED' ? getOfferExpiresAt(ride.assignedAt) : undefined,
    };
  },

  async publishLocation(userId: string, payload: unknown) {
    const driver = await getDriverProfileOrThrow(userId);
    const parsedPayload = driverLocationSchema.parse(payload);
    const location = await driverLocationsRepository.create({
      driverId: driver.id,
      lat: parsedPayload.lat,
      lng: parsedPayload.lng,
      heading: parsedPayload.heading,
      speedKmh: parsedPayload.speedKmh,
      accuracyM: parsedPayload.accuracyM,
      recordedAt: toRecordedAt(parsedPayload.timestamp),
      source: 'LIVE',
      syncedAt: new Date(),
    });

    await emitDriverLocationUpdate(driver.id, {
      lat: parsedPayload.lat,
      lng: parsedPayload.lng,
      heading: parsedPayload.heading,
    });

    return location;
  },

  async publishLocationBatch(userId: string, payload: unknown) {
    const driver = await getDriverProfileOrThrow(userId);
    const parsedPayload = driverLocationBatchSchema.parse(payload);
    const result = await driverLocationsRepository.createBatch(
      driver.id,
      parsedPayload.map((entry) => ({
        lat: entry.lat,
        lng: entry.lng,
        heading: entry.heading,
        speedKmh: entry.speedKmh,
        accuracyM: entry.accuracyM,
        recordedAt: toRecordedAt(entry.timestamp),
        source: 'OFFLINE_BUFFER',
      }))
    );

    if (result.lastLocation) {
      await emitDriverLocationUpdate(driver.id, {
        lat: result.lastLocation.lat,
        lng: result.lastLocation.lng,
        heading: result.lastLocation.heading,
      });
    }

    return {
      processedCount: result.processedCount,
    };
  },

  async setAvailability(userId: string, status: string) {
    const driver = await getDriverProfileOrThrow(userId);
    const payload = selfManagedAvailabilitySchema.parse({ status });

    const updatedDriver = await driversRepository.setAvailability(driver.id, payload.status);

    if (payload.status === 'DISPONIBIL') {
      try {
        await dispatchAutoAssignmentService.assignOldestPendingRide();
      } catch (error) {
        logger.error('Auto-assignment failed after driver became available', {
          driverId: driver.id,
          error,
        });
      }
    }

    return updatedDriver;
  },

  async getPushConfig() {
    return webPushService.getPublicConfig();
  },

  async savePushSubscription(
    userId: string,
    payload: unknown,
    options?: {
      userAgent?: string;
    }
  ) {
    await getDriverProfileOrThrow(userId);

    const parsedPayload = pushSubscriptionSchema.parse(payload);

    return webPushService.saveSubscription(userId, {
      ...parsedPayload,
      expirationTime:
        typeof parsedPayload.expirationTime === 'number' ? new Date(parsedPayload.expirationTime) : null,
      userAgent: options?.userAgent?.slice(0, 255),
    });
  },

  async deletePushSubscription(userId: string, payload: unknown) {
    await getDriverProfileOrThrow(userId);

    const parsedPayload = deletePushSubscriptionSchema.parse(payload);

    return {
      deletedCount: await webPushService.deleteSubscription(userId, parsedPayload.endpoint),
    };
  },

  async acceptRide(userId: string, rideId: string) {
    const { ride } = await getDriverRideOrThrow(userId, rideId);

    if (ride.status !== 'ASSIGNED') {
      throw new ConflictError('Cursa nu mai așteaptă acceptarea șoferului.', 'DRIVER_RIDE_ACCEPT_CONFLICT');
    }

    const updatedRide = unwrap(
      await updateRideStatusUseCase.execute({
        rideId,
        status: 'DRIVER_ON_WAY',
      })
    );

    await trackingService.syncRideTracking(updatedRide);
    rideGateway.emitUpdated(updatedRide);
    notifyClientAboutRide(updatedRide, 'driver-on-the-way');

    return updatedRide;
  },

  async rejectRide(userId: string, rideId: string) {
    const { driver, ride } = await getDriverRideOrThrow(userId, rideId);

    if (ride.status !== 'ASSIGNED') {
      throw new ConflictError('Cursa nu mai așteaptă acceptarea șoferului.', 'DRIVER_RIDE_REJECT_CONFLICT');
    }

    return rideOfferReassignmentService.reassignAfterDriverDecline(rideId, driver.id);
  },

  async markArrived(userId: string, rideId: string) {
    const { ride } = await getDriverRideOrThrow(userId, rideId);

    if (ride.status !== 'DRIVER_ON_WAY') {
      throw new ConflictError(
        'Poți anunța sosirea doar cât ești în drum spre client.',
        'DRIVER_RIDE_ARRIVE_CONFLICT'
      );
    }

    // Pressing the button twice (or retrying after a network error) keeps the first arrival time.
    if (ride.arrivedAt) {
      return ride;
    }

    const updatedRide = await ridesRepository.update(rideId, {
      arrivedAt: new Date().toISOString(),
    });

    await trackingService.syncRideTracking(updatedRide);
    rideGateway.emitUpdated(updatedRide);
    notifyClientAboutRide(updatedRide, 'driver-arrived');

    return updatedRide;
  },

  async startRide(userId: string, rideId: string) {
    const { ride } = await getDriverRideOrThrow(userId, rideId);

    if (ride.status !== 'DRIVER_ON_WAY') {
      throw new ConflictError(
        'Cursa poate fi pornită doar după confirmarea drumului către client.',
        'DRIVER_RIDE_START_CONFLICT'
      );
    }

    const updatedRide = unwrap(
      await updateRideStatusUseCase.execute({
        rideId,
        status: 'IN_PROGRESS',
      })
    );

    await trackingService.syncRideTracking(updatedRide);
    rideGateway.emitUpdated(updatedRide);

    return updatedRide;
  },

  async completeRide(userId: string, rideId: string) {
    const { ride } = await getDriverRideOrThrow(userId, rideId);

    if (ride.status !== 'IN_PROGRESS') {
      throw new ConflictError('Cursa poate fi finalizată doar după pornire.', 'DRIVER_RIDE_COMPLETE_CONFLICT');
    }

    const updatedRide = unwrap(
      await updateRideStatusUseCase.execute({
        rideId,
        status: 'COMPLETED',
      })
    );

    await trackingService.syncRideTracking(updatedRide);
    rideGateway.emitUpdated(updatedRide);
    notifyClientAboutRide(updatedRide, 'completed');

    return updatedRide;
  },
};

import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { PublicRideTrackingState, RideRecord, RideStatus, RideTrackingLink } from '@taxi/shared';
import { getRedis } from '@/config/redis';
import { prismaBaseClient } from '@/prisma/client';
import { ConflictError } from '@/shared/domain/domain.error';

const TRACKING_TOKEN_TTL_SECONDS = 4 * 60 * 60;
const TRACKABLE_STATUSES = new Set<RideStatus>(['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS']);
const LIVE_TRACKING_STATUSES = new Set<RideStatus>(['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS']);
const DEFAULT_ORGANIZATION_ID = '00000000-0000-0000-0000-000000000010';

type TrackingTokenPayload = {
  rideId: string;
  organizationId: string;
  expiresAt: string;
};

const trackedRideSelect = Prisma.validator<Prisma.RideSelect>()({
  id: true,
  driverId: true,
  vehicleId: true,
  dispatcherId: true,
  pickupAddress: true,
  dropoffAddress: true,
  pickupLat: true,
  pickupLng: true,
  dropoffLat: true,
  dropoffLng: true,
  distanceKm: true,
  durationMin: true,
  price: true,
  tariffZoneId: true,
  status: true,
  cancelReason: true,
  notes: true,
  assignedAt: true,
  arrivedAt: true,
  startedAt: true,
  completedAt: true,
  cancelledAt: true,
  cancelledBy: true,
  createdAt: true,
  organizationId: true,
  driver: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      lastLat: true,
      lastLng: true,
      lastSeenAt: true,
    },
  },
  vehicle: {
    select: {
      plateNumber: true,
    },
  },
  rating: {
    select: {
      score: true,
      comment: true,
      createdAt: true,
    },
  },
});

type TrackedRideEntity = Prisma.RideGetPayload<{ select: typeof trackedRideSelect }>;

const buildRideTokenKey = (rideId: string) => `tracking:ride:${rideId}`;
const buildTokenKey = (token: string) => `tracking:token:${token}`;

const toNumber = (value: Prisma.Decimal | number | null | undefined) => {
  if (value === null || value === undefined) {
    return 0;
  }

  return Number(value);
};

const toTimestamp = (value?: Date | null) => value?.toISOString();

const getReadyRedis = async () => {
  const redis = getRedis();

  if (redis.status === 'wait') {
    await redis.connect();
  }

  return redis;
};

const parseTrackingTokenPayload = (value: string | null): TrackingTokenPayload | null => {
  if (!value) {
    return null;
  }

  try {
    const parsedValue = JSON.parse(value) as Partial<TrackingTokenPayload>;

    if (
      typeof parsedValue.rideId !== 'string' ||
      typeof parsedValue.organizationId !== 'string' ||
      typeof parsedValue.expiresAt !== 'string'
    ) {
      return null;
    }

    return {
      rideId: parsedValue.rideId,
      organizationId: parsedValue.organizationId,
      expiresAt: parsedValue.expiresAt,
    };
  } catch {
    return null;
  }
};

const toRideRecord = (ride: TrackedRideEntity): RideRecord => ({
  id: ride.id,
  driverId: ride.driverId ?? undefined,
  driverName: ride.driver?.fullName,
  vehicleId: ride.vehicleId ?? undefined,
  vehiclePlate: ride.vehicle?.plateNumber,
  dispatcherId: ride.dispatcherId ?? undefined,
  pickupAddress: ride.pickupAddress,
  dropoffAddress: ride.dropoffAddress,
  pickupLat: toNumber(ride.pickupLat),
  pickupLng: toNumber(ride.pickupLng),
  dropoffLat: toNumber(ride.dropoffLat),
  dropoffLng: toNumber(ride.dropoffLng),
  distanceKm: toNumber(ride.distanceKm),
  durationMin: ride.durationMin ?? 0,
  price: toNumber(ride.price),
  tariffZoneId: ride.tariffZoneId ?? undefined,
  status: ride.status,
  cancelReason: ride.cancelReason ?? undefined,
  notes: ride.notes ?? undefined,
  assignedAt: toTimestamp(ride.assignedAt),
  arrivedAt: toTimestamp(ride.arrivedAt),
  startedAt: toTimestamp(ride.startedAt),
  completedAt: toTimestamp(ride.completedAt),
  cancelledAt: toTimestamp(ride.cancelledAt),
  cancelledBy: ride.cancelledBy ?? undefined,
  createdAt: toTimestamp(ride.createdAt) ?? '',
  ratingScore: ride.rating?.score as RideRecord['ratingScore'],
  ratingComment: ride.rating?.comment ?? undefined,
  ratedAt: toTimestamp(ride.rating?.createdAt),
});

const toPublicRideTrackingState = (
  token: string,
  expiresAt: string,
  ride: TrackedRideEntity
): PublicRideTrackingState => {
  const driver = ride.driver;

  return {
    token,
    expiresAt,
    ride: toRideRecord(ride),
    driver: driver
      ? {
          id: driver.id,
          fullName: driver.fullName,
          phone: driver.phone,
          vehiclePlate: ride.vehicle?.plateNumber ?? undefined,
        }
      : undefined,
    lastLocation:
      driver && driver.lastLat !== null && driver.lastLng !== null
        ? {
            lat: toNumber(driver.lastLat),
            lng: toNumber(driver.lastLng),
            recordedAt: toTimestamp(driver.lastSeenAt),
          }
        : undefined,
  };
};

const loadTrackedRide = async (rideId: string, organizationId: string) =>
  prismaBaseClient.ride.findFirst({
    where: {
      id: rideId,
      organizationId,
    },
    select: trackedRideSelect,
  });

const resolveTrackingOrganizationId = (organizationId?: string | null) =>
  organizationId ?? DEFAULT_ORGANIZATION_ID;

export const trackingService = {
  async ensureRideTrackingToken(rideId: string, organizationId?: string | null): Promise<RideTrackingLink> {
    const redis = await getReadyRedis();
    const resolvedOrganizationId = resolveTrackingOrganizationId(organizationId);
    const existingToken = await redis.get(buildRideTokenKey(rideId));

    if (existingToken) {
      const existingPayload = parseTrackingTokenPayload(await redis.get(buildTokenKey(existingToken)));

      if (existingPayload && existingPayload.organizationId === resolvedOrganizationId) {
        return {
          rideId,
          token: existingToken,
          url: '',
          expiresAt: existingPayload.expiresAt,
        };
      }
    }

    const token = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + TRACKING_TOKEN_TTL_SECONDS * 1000).toISOString();
    const payload: TrackingTokenPayload = {
      rideId,
      organizationId: resolvedOrganizationId,
      expiresAt,
    };

    const transaction = redis.multi();
    transaction.set(buildTokenKey(token), JSON.stringify(payload), 'EX', TRACKING_TOKEN_TTL_SECONDS);
    transaction.set(buildRideTokenKey(rideId), token, 'EX', TRACKING_TOKEN_TTL_SECONDS);
    await transaction.exec();

    return {
      rideId,
      token,
      url: '',
      expiresAt,
    };
  },

  async invalidateRideTracking(rideId: string) {
    const redis = await getReadyRedis();
    const token = await redis.get(buildRideTokenKey(rideId));

    if (!token) {
      return;
    }

    await redis.del(buildRideTokenKey(rideId), buildTokenKey(token));
  },

  async syncRideTracking(ride: Pick<RideRecord, 'id' | 'status'>, organizationId?: string | null) {
    const resolvedOrganizationId =
      organizationId ??
      (
        await prismaBaseClient.ride.findUnique({
          where: { id: ride.id },
          select: { organizationId: true },
        })
      )?.organizationId ??
      DEFAULT_ORGANIZATION_ID;

    if (TRACKABLE_STATUSES.has(ride.status)) {
      await this.ensureRideTrackingToken(ride.id, resolvedOrganizationId);
      return;
    }

    await this.invalidateRideTracking(ride.id);
  },

  async getRideTrackingLink(rideId: string, organizationId?: string | null) {
    const resolvedOrganizationId = resolveTrackingOrganizationId(organizationId);
    const ride = await prismaBaseClient.ride.findFirst({
      where: {
        id: rideId,
        organizationId: resolvedOrganizationId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!ride) {
      return null;
    }

    if (!TRACKABLE_STATUSES.has(ride.status as RideStatus)) {
      throw new ConflictError('Tracking-ul public este disponibil doar pentru curse active.', 'RIDE_TRACKING_NOT_AVAILABLE');
    }

    return this.ensureRideTrackingToken(rideId, resolvedOrganizationId);
  },

  async resolveTrackingToken(token: string) {
    const redis = await getReadyRedis();
    return parseTrackingTokenPayload(await redis.get(buildTokenKey(token)));
  },

  async getPublicTrackingState(token: string, requestOrganizationId?: string | null) {
    const trackingPayload = await this.resolveTrackingToken(token);

    if (!trackingPayload) {
      return null;
    }

    if (requestOrganizationId && trackingPayload.organizationId !== requestOrganizationId) {
      return null;
    }

    const ride = await loadTrackedRide(trackingPayload.rideId, trackingPayload.organizationId);

    if (!ride) {
      return null;
    }

    if (!TRACKABLE_STATUSES.has(ride.status as RideStatus)) {
      await this.invalidateRideTracking(ride.id);
    }

    return toPublicRideTrackingState(token, trackingPayload.expiresAt, ride);
  },

  async getPublicTrackingStatus(token: string, requestOrganizationId?: string | null) {
    return this.getPublicTrackingState(token, requestOrganizationId);
  },

  async findTrackedRideIdByDriverId(driverId: string) {
    const ride = await prismaBaseClient.ride.findFirst({
      where: {
        driverId,
        status: {
          in: [...LIVE_TRACKING_STATUSES],
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
      },
    });

    return ride?.id;
  },
};

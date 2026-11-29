import { cardPreauthService } from '@/modules/payments/card-preauth.service';
import type { DatabaseClient } from '@/config/database';
import { driversRepository } from '@/repositories/drivers.repository';
import { paymentsRepository } from '@/repositories/payments.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import { vehiclesRepository } from '@/repositories/vehicles.repository';
import { notificationsService } from '@/services/notifications.service';
import type {
  RideAssignedOutboxEvent,
  RideCancelledOutboxEvent,
  RideCompletedOutboxEvent,
  RideEnRouteOutboxEvent,
  RideReassignedOutboxEvent,
  RideStartedOutboxEvent,
} from '@/shared/outbox/domain-events';
import { env } from '@/config/env';
import { rideOfferQueueService } from '@/modules/rides/infrastructure/services/ride-offer-queue.service';
import { rideOfferStateService } from '@/modules/rides/infrastructure/services/ride-offer-state.service';

const getShortId = (value: string) => value.slice(0, 8).toUpperCase();

export const handleRideReassignedOutboxEvent = async (event: RideReassignedOutboxEvent, db: DatabaseClient) => {
  const ride = await ridesRepository.findById(event.payload.rideId, db);
  if (!ride || ride.driverId === event.payload.previousDriverId) {
    return undefined;
  }

  const activeRideCount = await db.ride.count({
    where: {
      driverId: event.payload.previousDriverId,
      status: { in: ['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'] },
    },
  });
  if (activeRideCount === 0) {
    await db.driver.updateMany({
      where: {
        id: event.payload.previousDriverId,
        status: 'PENDING_RESPONSE',
        rides: {
          none: { status: { in: ['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'] } },
        },
      },
      data: { status: 'DISPONIBIL' },
    });
  }

  return undefined;
};

export const handleRideAssignedOutboxEvent = async (event: RideAssignedOutboxEvent, db: DatabaseClient) => {
  const { count: claimedDriverAssignment } = await db.driver.updateMany({
    where: {
      id: event.payload.driverId,
      rides: {
        some: {
          id: event.payload.rideId,
          status: 'ASSIGNED',
          driverId: event.payload.driverId,
        },
      },
    },
    data: {
      status: 'PENDING_RESPONSE',
    },
  });

  // Ignore stale outbox deliveries when the ride was reassigned before this handler
  // could move the driver into the pending-response state.
  if (claimedDriverAssignment === 0) {
    return undefined;
  }

  const [ride, driver] = await Promise.all([
    ridesRepository.findById(event.payload.rideId, db),
    driversRepository.findById(event.payload.driverId, db),
  ]);

  if (!ride || ride.driverId !== event.payload.driverId || ride.status !== 'ASSIGNED') {
    return undefined;
  }

  const offerExpiresAt = ride.assignedAt
    ? new Date(new Date(ride.assignedAt).getTime() + env.DRIVER_RIDE_OFFER_TIMEOUT_MS).toISOString()
    : undefined;
  const operationalNotifications = await notificationsService.createForOperationalUsers(
    {
      type: event.type,
      title: `Cursă alocată: ${getShortId(event.payload.rideId)}`,
      body: `Cursa ${getShortId(event.payload.rideId)} a fost alocată lui ${driver?.fullName ?? 'unui șofer'}.`,
      data: {
        rideId: event.payload.rideId,
        driverId: event.payload.driverId,
        vehicleId: event.payload.vehicleId,
      },
    },
    db
  );
  const driverNotifications =
    driver?.userId
      ? await notificationsService.createForUser(
          {
            userId: driver.userId,
            type: 'ride.offer',
            title: 'Cursă nouă disponibilă',
            body: `${ride.pickupAddress} -> ${ride.dropoffAddress}`,
            data: {
              rideId: ride.id,
              driverId: driver.id,
              pickupAddress: ride.pickupAddress,
              dropoffAddress: ride.dropoffAddress,
              price: ride.price,
              distanceKm: ride.distanceKm,
              durationMin: ride.durationMin,
              offerExpiresAt,
            },
          },
          db
        )
      : [];

  await rideOfferStateService.addAttemptedDriver(event.payload.rideId, event.payload.driverId);
  await rideOfferQueueService.scheduleRideOfferTimeout({
    rideId: event.payload.rideId,
    driverId: event.payload.driverId,
    assignedAt: ride.assignedAt ?? new Date().toISOString(),
  });

  return [
    () => notificationsService.emitCreatedNotifications([...operationalNotifications, ...driverNotifications]),
  ];
};

export const handleRideEnRouteOutboxEvent = async (event: RideEnRouteOutboxEvent, db: DatabaseClient) => {
  const ride = await ridesRepository.findById(event.payload.rideId, db);

  if (!ride || ride.driverId !== event.payload.driverId || ride.status !== 'DRIVER_ON_WAY') {
    return undefined;
  }

  if (event.payload.driverId) {
    await driversRepository.setAvailability(event.payload.driverId, 'DRIVER_ON_WAY', db);
  }

  return [() => rideOfferStateService.clearRide(event.payload.rideId)];
};

export const handleRideStartedOutboxEvent = async (event: RideStartedOutboxEvent, db: DatabaseClient) => {
  const ride = await ridesRepository.findById(event.payload.rideId, db);

  if (!ride || ride.driverId !== event.payload.driverId || ride.status !== 'IN_PROGRESS') {
    return undefined;
  }

  if (event.payload.driverId) {
    await driversRepository.setAvailability(event.payload.driverId, 'IN_CURSA', db);
  }

  return undefined;
};

export const handleRideCompletedOutboxEvent = async (event: RideCompletedOutboxEvent, db: DatabaseClient) => {
  const ride = await ridesRepository.findById(event.payload.rideId, db);

  if (!ride || ride.status !== 'COMPLETED') {
    return undefined;
  }

  // Pre-authorized card rides are captured here (a Stripe error throws, so the event is retried);
  // every other ride gets a payment record for its own method (cash/voucher are settled offline).
  const capturedPreauthorization = await cardPreauthService.captureForCompletedRide(
    event.payload.rideId,
    event.payload.price,
    db
  );

  if (!capturedPreauthorization) {
    await paymentsRepository.createForRide(event.payload.rideId, event.payload.price, ride.paymentMethod ?? 'CASH', db);
  }
  const driver = event.payload.driverId ? await driversRepository.findById(event.payload.driverId, db) : null;

  if (event.payload.driverId) {
    await driversRepository.incrementRideStats(event.payload.driverId, event.payload.distanceKm, db);
    await driversRepository.setAvailability(event.payload.driverId, 'DISPONIBIL', db);
  }

  if (event.payload.vehicleId) {
    await vehiclesRepository.incrementKm(event.payload.vehicleId, event.payload.distanceKm, db);
  }

  const notifications = await notificationsService.createForOperationalUsers(
    {
      type: event.type,
      title: `Cursă finalizată: ${getShortId(event.payload.rideId)}`,
      body: `Cursa ${getShortId(event.payload.rideId)} s-a încheiat la ${event.payload.price.toFixed(2)} RON.`,
      data: {
        rideId: event.payload.rideId,
        driverId: event.payload.driverId,
        driverName: driver?.fullName,
        vehicleId: event.payload.vehicleId,
        distanceKm: event.payload.distanceKm,
        price: event.payload.price,
      },
    },
    db
  );

  return [
    () => notificationsService.emitCreatedNotifications(notifications),
    () => rideOfferStateService.clearRide(event.payload.rideId),
    // Marks the payment paid, stores the receipt and issues the invoice. Loaded lazily to keep
    // the payments module (billing, Stripe webhooks) out of this module's import graph.
    ...(capturedPreauthorization
      ? [
          () =>
            import('@/modules/payments/payments.service').then(({ paymentsService }) =>
              paymentsService.syncPaymentIntentStatus(event.payload.rideId)
            ),
        ]
      : []),
  ];
};

export const handleRideCancelledOutboxEvent = async (event: RideCancelledOutboxEvent, db: DatabaseClient) => {
  const ride = await ridesRepository.findById(event.payload.rideId, db);

  if (!ride || ride.status !== 'CANCELLED') {
    return undefined;
  }

  await cardPreauthService.releaseForCancelledRide(event.payload.rideId, db);

  if (event.payload.driverId) {
    await driversRepository.setAvailability(event.payload.driverId, 'DISPONIBIL', db);
  }

  const notifications = await notificationsService.createForOperationalUsers(
    {
      type: event.type,
      title: `Cursă anulată: ${getShortId(event.payload.rideId)}`,
      body: `Cursa ${getShortId(event.payload.rideId)} a fost anulată din fluxul operațional.`,
      data: {
        rideId: event.payload.rideId,
        driverId: event.payload.driverId,
      },
    },
    db
  );

  return [() => notificationsService.emitCreatedNotifications(notifications), () => rideOfferStateService.clearRide(event.payload.rideId)];
};

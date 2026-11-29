import { runInTransaction } from '@/config/database';
import { dispatchAutoAssignmentService } from '@/modules/dispatch/application/services/auto-assignment.service';
import { RideEntity } from '@/modules/rides/domain/entities/ride.entity';
import { RideNotFoundError } from '@/modules/rides/domain/errors/domain.error';
import { outboxRepository } from '@/repositories/outbox.repository';
import { driversRepository } from '@/repositories/drivers.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import { rideOfferStateService } from '@/modules/rides/infrastructure/services/ride-offer-state.service';
import { trackingService } from '@/modules/tracking/tracking.service';
import { ConflictError, ForbiddenError } from '@/shared/domain/domain.error';
import { rideGateway } from '@/websocket/ride.gateway';

export const rideOfferReassignmentService = {
  async reassignAfterDriverDecline(rideId: string, driverId: string) {
    const attemptedDriverIds = new Set(await rideOfferStateService.listAttemptedDriverIds(rideId));
    attemptedDriverIds.add(driverId);

    const result = await runInTransaction(async (tx) => {
      const ride = await ridesRepository.findById(rideId, tx);

      if (!ride) {
        throw new RideNotFoundError(rideId);
      }

      if (ride.driverId !== driverId) {
        throw new ForbiddenError('Cursa nu este alocată șoferului curent.', 'DRIVER_RIDE_FORBIDDEN');
      }

      if (ride.status !== 'ASSIGNED') {
        throw new ConflictError('Oferta de cursă nu mai poate fi respinsă.', 'DRIVER_RIDE_REJECT_CONFLICT');
      }

      await driversRepository.setAvailability(driverId, 'DISPONIBIL', tx);

      const nextCandidate = await dispatchAutoAssignmentService.selectBestDriverForPickup({
        pickupLat: ride.pickupLat,
        pickupLng: ride.pickupLng,
        ridePrice: ride.price,
        corporateAccountId: ride.corporateAccountId,
        excludedDriverIds: [...attemptedDriverIds],
        db: tx,
      });

      const nextDriver = nextCandidate?.driver;

      if (!nextDriver) {
        return {
          ride: await ridesRepository.update(
            rideId,
            {
              driverId: null,
              vehicleId: null,
              status: 'PENDING',
              assignedAt: null,
              arrivedAt: null,
            },
            tx
          ),
          requeued: true,
          previousDriverId: driverId,
        };
      }

      const rideEntity = RideEntity.rehydrate(ride);
      const assignResult = rideEntity.assign(nextDriver.id, nextDriver.currentVehicleId, {
        source: 'AUTO_REASSIGN_AFTER_DRIVER_DECLINE',
        reason: 'AUTO_REASSIGNED_AFTER_DRIVER_DECLINE',
        score: nextCandidate
          ? {
              ...nextCandidate.score,
              hasActiveShift: nextCandidate.hasActiveShift,
            }
          : undefined,
      });

      if (!assignResult.ok) {
        throw assignResult.error;
      }

      const updatedRide = await ridesRepository.update(rideId, rideEntity.toPersistencePayload(), tx);

      for (const event of rideEntity.pullDomainEvents()) {
        await outboxRepository.enqueue(event, tx);
      }

      return {
        ride: updatedRide,
        requeued: false,
        previousDriverId: driverId,
      };
    });

    await trackingService.syncRideTracking(result.ride);
    if (!result.requeued && result.ride.driverId && result.previousDriverId !== result.ride.driverId) {
      rideGateway.emitReassigned({
        rideId,
        previousDriverId: result.previousDriverId,
        newDriverId: result.ride.driverId,
        reason: 'AUTO_REASSIGNED_AFTER_DRIVER_DECLINE',
      });
    }
    rideGateway.emitUpdated(result.ride);

    return result.ride;
  },
};

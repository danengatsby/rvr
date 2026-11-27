import type { DatabaseClient } from '@/config/database';
import { runInTransaction } from '@/config/database';
import { rankDriversForDispatch, type RankedDispatchDriver } from '@/modules/dispatch/domain/services/driver-ranking.domain-service';
import { RideEntity } from '@/modules/rides/domain/entities/ride.entity';
import { Coordinates } from '@/modules/rides/domain/value-objects/coordinates.vo';
import { rideOfferStateService } from '@/modules/rides/infrastructure/services/ride-offer-state.service';
import { trackingService } from '@/modules/tracking/tracking.service';
import { driversRepository } from '@/repositories/drivers.repository';
import { outboxRepository } from '@/repositories/outbox.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import { geoConfigService } from '@/services/geo-config.service';
import type { DriverRecord, RideRecord } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { rideGateway } from '@/websocket/ride.gateway';

type DriverSelectorPort = {
  findAvailableForAllocation(db?: DatabaseClient): Promise<DriverRecord[]>;
  findActiveShiftDriverIds(driverIds: string[], db?: DatabaseClient): Promise<string[]>;
};

type RideAssignmentRepositoryPort = {
  findOldestPending(db?: DatabaseClient): Promise<RideRecord | null>;
  assignIfPending(
    id: string,
    payload: { driverId: string; vehicleId?: string; assignedAt: string },
    db?: DatabaseClient
  ): Promise<RideRecord | null>;
};

type DispatchAutoAssignmentServiceDependencies = {
  driverRepository: DriverSelectorPort;
  rideRepository: RideAssignmentRepositoryPort;
};

const createDispatchAutoAssignmentService = ({
  driverRepository,
  rideRepository,
}: DispatchAutoAssignmentServiceDependencies) => {
  const selectBestDriverForPickup = async ({
    pickupLat,
    pickupLng,
    ridePrice,
    corporateAccountId,
    excludedDriverIds = [],
    db,
  }: {
    pickupLat?: number;
    pickupLng?: number;
    ridePrice?: number;
    corporateAccountId?: string;
    excludedDriverIds?: string[];
    db?: DatabaseClient;
  }): Promise<RankedDispatchDriver | null> => {
    const fallbackCenter = geoConfigService.getCachedMapCenter();
    const pickupCoordinates = Coordinates.create(pickupLat ?? fallbackCenter.lat, pickupLng ?? fallbackCenter.lng);

    if (!pickupCoordinates.ok) {
      throw pickupCoordinates.error;
    }

    const excludedDriverIdsSet = new Set(excludedDriverIds);
    const availableDrivers = (await driverRepository.findAvailableForAllocation(db)).filter(
      (driver) => !excludedDriverIdsSet.has(driver.id)
    );

    if (!availableDrivers.length) {
      return null;
    }

    const activeShiftDriverIds = new Set(
      await driverRepository.findActiveShiftDriverIds(
        availableDrivers.map((driver) => driver.id),
        db
      )
    );

    return (
      (
        await rankDriversForDispatch(pickupCoordinates.value, availableDrivers, activeShiftDriverIds, {
          ridePrice,
          corporateAccountId,
        })
      )[0] ?? null
    );
  };

  const assignOldestPendingRide = async () => {
    const assignedRide = await runInTransaction(async (tx) => {
      const pendingRide = await rideRepository.findOldestPending(tx);

      if (!pendingRide) {
        return null;
      }

      const bestCandidate = await selectBestDriverForPickup({
        pickupLat: pendingRide.pickupLat,
        pickupLng: pendingRide.pickupLng,
        ridePrice: pendingRide.price,
        corporateAccountId: pendingRide.corporateAccountId,
        excludedDriverIds: await rideOfferStateService.listAttemptedDriverIds(pendingRide.id),
        db: tx,
      });

      if (!bestCandidate) {
        return null;
      }

      const rideEntity = RideEntity.rehydrate(pendingRide);
      const assignResult = rideEntity.assign(bestCandidate.driver.id, bestCandidate.driver.currentVehicleId, {
        source: 'AUTO_PENDING_QUEUE',
        score: {
          ...bestCandidate.score,
          hasActiveShift: bestCandidate.hasActiveShift,
        },
      });

      if (!assignResult.ok) {
        throw assignResult.error;
      }

      const updatedRide = await rideRepository.assignIfPending(
        pendingRide.id,
        {
          driverId: bestCandidate.driver.id,
          vehicleId: bestCandidate.driver.currentVehicleId,
          assignedAt: rideEntity.toPersistencePayload().assignedAt ?? new Date().toISOString(),
        },
        tx
      );

      if (!updatedRide) {
        return null;
      }

      for (const event of rideEntity.pullDomainEvents()) {
        await outboxRepository.enqueue(event, tx);
      }

      logger.info('Auto-assigned oldest pending ride', {
        rideId: updatedRide.id,
        driverId: bestCandidate.driver.id,
        totalScore: bestCandidate.score.total,
      });

      return updatedRide;
    });

    if (!assignedRide) {
      return null;
    }

    await rideOfferStateService.clearRide(assignedRide.id);
    await trackingService.syncRideTracking(assignedRide);
    rideGateway.emitUpdated(assignedRide);

    return assignedRide;
  };

  return {
    selectBestDriverForPickup,
    assignOldestPendingRide,
  };
};

export const dispatchAutoAssignmentService = createDispatchAutoAssignmentService({
  driverRepository: {
    findAvailableForAllocation: (db) => driversRepository.findAvailableForAllocation(db),
    findActiveShiftDriverIds: (driverIds, db) => driversRepository.findActiveShiftDriverIds(driverIds, db),
  },
  rideRepository: {
    findOldestPending: (db) => ridesRepository.findOldestPending(db),
    assignIfPending: (id, payload, db) => ridesRepository.assignIfPending(id, payload, db),
  },
});

import type { DispatchOverviewReadRepositoryPort } from '@/modules/dispatch/domain/ports';
import { driversRepository } from '@/repositories/drivers.repository';
import { outboxRepository } from '@/repositories/outbox.repository';
import { ridesRepository } from '@/repositories/rides.repository';

export const dispatchOverviewRepositoryAdapter: DispatchOverviewReadRepositoryPort = {
  findActiveRides: () => ridesRepository.findDispatchActive(),
  findPendingRides: () => ridesRepository.findPending(),
  findAvailableDrivers: () => driversRepository.findAvailableForAllocation(),
  findAllDrivers: () => driversRepository.findAll(),
  findAssignmentRationaleByRideIds: (rideIds) => outboxRepository.findLatestRideAssignmentRationaleByRideIds(rideIds),
};

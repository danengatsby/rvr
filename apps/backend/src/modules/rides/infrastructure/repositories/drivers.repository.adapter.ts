import type { DriverRepositoryPort } from '@/modules/rides/domain/ports';
import { driversRepository } from '@/repositories/drivers.repository';

export const driverRepositoryAdapter: DriverRepositoryPort = {
  findAvailableForAllocation: () => driversRepository.findAvailableForAllocation(),
  findActiveShiftDriverIds: (driverIds) => driversRepository.findActiveShiftDriverIds(driverIds),
  findById: (id) => driversRepository.findById(id),
  findAvailableDriver: (id) => driversRepository.findAvailableForAssignment(id),
};

import type { DriverRepositoryPort } from '@/modules/drivers/domain/ports';
import { driversRepository } from '@/repositories/drivers.repository';

export const driverRepositoryAdapter: DriverRepositoryPort = {
  findMany: (page, pageSize) => driversRepository.findMany(page, pageSize),
  findById: (id) => driversRepository.findById(id),
  update: (id, payload) => driversRepository.update(id, payload),
  setVehicle: (id, vehicleId) => driversRepository.setVehicle(id, vehicleId),
  setAvailability: (id, status) => driversRepository.setAvailability(id, status),
};

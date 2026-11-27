import type { DashboardReadRepositoryPort } from '@/modules/reports/domain/ports';
import { driversRepository } from '@/repositories/drivers.repository';
import { ridesRepository } from '@/repositories/rides.repository';
import { vehiclesRepository } from '@/repositories/vehicles.repository';

export const dashboardReadRepositoryAdapter: DashboardReadRepositoryPort = {
  findActiveRides: () => ridesRepository.findActive(),
  findAllDrivers: () => driversRepository.findAll(),
  findUnavailableVehicles: () => vehiclesRepository.findUnavailable(),
};

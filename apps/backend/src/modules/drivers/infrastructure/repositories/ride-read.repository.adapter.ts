import type { DriverRideReadRepositoryPort } from '@/modules/drivers/domain/ports';
import { ridesRepository } from '@/repositories/rides.repository';

export const driverRideReadRepositoryAdapter: DriverRideReadRepositoryPort = {
  findByDriverId: (driverId) => ridesRepository.findByDriverId(driverId),
};

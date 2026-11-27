import type { RideRepositoryPort } from '@/modules/rides/domain/ports';
import { ridesRepository } from '@/repositories/rides.repository';

export const rideRepositoryAdapter: RideRepositoryPort = {
  findMany: (page, pageSize, filters) => ridesRepository.findMany(page, pageSize, filters),
  findById: (id) => ridesRepository.findById(id),
  findActive: (filters) => ridesRepository.findActive(filters),
  countAll: () => ridesRepository.countAll(),
  countByStatuses: (statuses) => ridesRepository.countByStatuses(statuses),
  getCompletedAveragePrice: () => ridesRepository.getCompletedAveragePrice(),
};

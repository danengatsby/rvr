import type { RideListFilters, RideRepositoryPort } from '@/modules/rides/domain/ports';

export const createListRidesQuery = (rideRepository: RideRepositoryPort) => ({
  execute(page = 1, pageSize = 10, filters?: RideListFilters) {
    return rideRepository.findMany(page, pageSize, filters);
  },
});

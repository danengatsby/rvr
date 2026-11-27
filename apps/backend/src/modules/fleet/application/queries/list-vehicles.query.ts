import type { FleetRepositoryPort } from '@/modules/fleet/domain/ports';

export const createListVehiclesQuery = (fleetRepository: FleetRepositoryPort) => ({
  execute(page = 1, pageSize = 10) {
    return fleetRepository.findMany(page, pageSize);
  },
});

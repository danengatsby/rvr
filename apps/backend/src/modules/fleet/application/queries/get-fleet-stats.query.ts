import type { FleetRepositoryPort } from '@/modules/fleet/domain/ports';

export const createGetFleetStatsQuery = (fleetRepository: FleetRepositoryPort) => ({
  execute() {
    return fleetRepository.getStats();
  },
});

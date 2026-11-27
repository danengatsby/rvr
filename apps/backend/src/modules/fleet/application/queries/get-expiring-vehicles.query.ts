import type { FleetRepositoryPort } from '@/modules/fleet/domain/ports';

export const createGetExpiringVehiclesQuery = (fleetRepository: FleetRepositoryPort) => ({
  execute(withinDays = 30) {
    return fleetRepository.findExpiring(withinDays);
  },
});

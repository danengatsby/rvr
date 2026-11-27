import type { FleetRepositoryPort } from '@/modules/fleet/domain/ports';

export const createGetVehicleByIdQuery = (fleetRepository: FleetRepositoryPort) => ({
  execute(id: string) {
    return fleetRepository.findById(id);
  },
});

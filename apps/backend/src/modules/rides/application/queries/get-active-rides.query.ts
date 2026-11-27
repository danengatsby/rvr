import type { RideRepositoryPort } from '@/modules/rides/domain/ports';

export const createGetActiveRidesQuery = (rideRepository: RideRepositoryPort) => ({
  execute() {
    return rideRepository.findActive();
  },
});

import type { RideRepositoryPort } from '@/modules/rides/domain/ports';

export const createGetRideByIdQuery = (rideRepository: RideRepositoryPort) => ({
  execute(rideId: string) {
    return rideRepository.findById(rideId);
  },
});

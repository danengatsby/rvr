import type { RideRepositoryPort } from '@/modules/rides/domain/ports';

export const createGetRideStatsQuery = (rideRepository: RideRepositoryPort) => ({
  async execute() {
    const [total, active, averagePrice] = await Promise.all([
      rideRepository.countAll(),
      rideRepository.countByStatuses(['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS']),
      rideRepository.getCompletedAveragePrice(),
    ]);

    return {
      total,
      active,
      averagePrice,
    };
  },
});

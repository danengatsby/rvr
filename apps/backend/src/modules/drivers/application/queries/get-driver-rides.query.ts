import { DriverNotFoundError } from '@/modules/drivers/domain/drivers.errors';
import type { DriverRepositoryPort, DriverRideReadRepositoryPort } from '@/modules/drivers/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { RideRecord } from '@/types/models.types';

type Dependencies = {
  driverRepository: DriverRepositoryPort;
  rideReadRepository: DriverRideReadRepositoryPort;
};

export const createGetDriverRidesQuery = ({ driverRepository, rideReadRepository }: Dependencies) => ({
  async execute(id: string): Promise<Result<RideRecord[], DriverNotFoundError>> {
    const driver = await driverRepository.findById(id);
    if (!driver) {
      return err(new DriverNotFoundError(id));
    }

    return ok(await rideReadRepository.findByDriverId(id));
  },
});

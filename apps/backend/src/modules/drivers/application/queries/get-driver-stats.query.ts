import { DriverNotFoundError } from '@/modules/drivers/domain/drivers.errors';
import type { DriverRepositoryPort } from '@/modules/drivers/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';

export const createGetDriverStatsQuery = (driverRepository: DriverRepositoryPort) => ({
  async execute(
    id: string
  ): Promise<
    Result<
      {
        ratingAvg: number;
        totalRides: number;
        totalKm: number;
        licenseExpiry: string;
      },
      DriverNotFoundError
    >
  > {
    const driver = await driverRepository.findById(id);
    if (!driver) {
      return err(new DriverNotFoundError(id));
    }

    return ok({
      ratingAvg: driver.ratingAvg,
      totalRides: driver.totalRides,
      totalKm: driver.totalKm,
      licenseExpiry: driver.licenseExpiry,
    });
  },
});

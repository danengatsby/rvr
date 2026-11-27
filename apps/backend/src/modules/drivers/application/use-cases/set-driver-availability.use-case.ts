import type { DriverStatus } from '@taxi/shared';
import { DriverNotFoundError } from '@/modules/drivers/domain/drivers.errors';
import type { DriverRepositoryPort, DriverWriteTransactionPort } from '@/modules/drivers/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { DriverRecord } from '@/types/models.types';

export const createSetDriverAvailabilityUseCase = (
  driverRepository: DriverRepositoryPort,
  driverWriter: DriverWriteTransactionPort
) => ({
  async execute(id: string, status: DriverStatus): Promise<Result<DriverRecord, DriverNotFoundError>> {
    const driver = await driverRepository.findById(id);
    if (!driver) {
      return err(new DriverNotFoundError(id));
    }

    return ok(await driverWriter.setAvailability(id, status));
  },
});

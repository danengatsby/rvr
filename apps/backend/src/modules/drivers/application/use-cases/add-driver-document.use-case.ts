import { DriverNotFoundError } from '@/modules/drivers/domain/drivers.errors';
import type { DriverRepositoryPort, DriverStoredDocumentInput, DriverWriteTransactionPort } from '@/modules/drivers/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { DriverRecord } from '@/types/models.types';

export const createAddDriverDocumentUseCase = (
  driverRepository: DriverRepositoryPort,
  driverWriter: DriverWriteTransactionPort
) => ({
  async execute(id: string, payload: DriverStoredDocumentInput): Promise<Result<DriverRecord, DriverNotFoundError>> {
    const driver = await driverRepository.findById(id);
    if (!driver) {
      return err(new DriverNotFoundError(id));
    }

    return ok(await driverWriter.addDocument(id, payload));
  },
});

import { VehicleNotFoundError } from '@/modules/fleet/domain/fleet.errors';
import type { FleetRepositoryPort, FleetWriteTransactionPort, VehicleStoredDocumentInput } from '@/modules/fleet/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { VehicleRecord } from '@/types/models.types';

export const createAddVehicleDocumentUseCase = (
  fleetRepository: FleetRepositoryPort,
  fleetWriter: FleetWriteTransactionPort
) => ({
  async execute(
    id: string,
    payload: VehicleStoredDocumentInput
  ): Promise<Result<VehicleRecord, VehicleNotFoundError>> {
    const existingVehicle = await fleetRepository.findById(id);
    if (!existingVehicle) {
      return err(new VehicleNotFoundError(id));
    }

    return ok(await fleetWriter.addVehicleDocument(id, payload));
  },
});

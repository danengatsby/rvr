import { VehicleNotFoundError } from '@/modules/fleet/domain/fleet.errors';
import type { FleetRepositoryPort, FleetWriteTransactionPort } from '@/modules/fleet/domain/ports';
import { err, ok, type Result } from '@/shared/domain/result';
import type { VehicleRecord } from '@/types/models.types';

export const createSoftDeleteVehicleUseCase = (
  fleetRepository: FleetRepositoryPort,
  fleetWriter: FleetWriteTransactionPort
) => ({
  async execute(id: string): Promise<Result<VehicleRecord, VehicleNotFoundError>> {
    const existingVehicle = await fleetRepository.findById(id);
    if (!existingVehicle) {
      return err(new VehicleNotFoundError(id));
    }

    return ok(await fleetWriter.retireVehicle(id));
  },
});

import type { VehicleCreateInput } from '@taxi/shared';
import type { FleetWriteTransactionPort } from '@/modules/fleet/domain/ports';

export const createCreateVehicleUseCase = (fleetWriter: FleetWriteTransactionPort) => ({
  execute(payload: VehicleCreateInput) {
    return fleetWriter.createVehicle(payload);
  },
});

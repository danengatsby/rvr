import type { VehicleCreateInput, VehicleSchema } from '../schemas/vehicle.schema.js';

export type CreateVehicleRequest = VehicleCreateInput;
export type UpdateVehicleRequest = Partial<VehicleSchema>;

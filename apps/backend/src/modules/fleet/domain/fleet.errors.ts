import { NotFoundError } from '@/shared/domain/domain.error';

export class VehicleNotFoundError extends NotFoundError {
  constructor(vehicleId: string) {
    super(`Vehicle ${vehicleId} was not found`, 'VEHICLE_NOT_FOUND');
  }
}

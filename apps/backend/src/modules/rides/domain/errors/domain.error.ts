import { DomainError, DomainValidationError } from '@/shared/domain/domain.error';

export class RideNotFoundError extends DomainError {
  constructor(rideId: string) {
    super(`Ride ${rideId} was not found`, 'RIDE_NOT_FOUND', 404);
  }
}

export class DriverUnavailableError extends DomainError {
  constructor(driverId: string) {
    super(`Driver ${driverId} is unavailable`, 'DRIVER_UNAVAILABLE', 422);
  }
}

export class InvalidRideStateError extends DomainError {
  constructor(currentStatus: string, nextStatus: string) {
    super(`Invalid ride transition ${currentStatus} -> ${nextStatus}`, 'INVALID_RIDE_STATE', 409);
  }
}

export { DomainError, DomainValidationError };

import { NotFoundError } from '@/shared/domain/domain.error';

export class DriverNotFoundError extends NotFoundError {
  constructor(driverId: string) {
    super(`Driver ${driverId} was not found`, 'DRIVER_NOT_FOUND');
  }
}

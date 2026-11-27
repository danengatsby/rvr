import { DomainValidationError } from '@/modules/rides/domain/errors/domain.error';
import { err, ok, type Result } from '@/modules/rides/domain/result';
import { haversineDistanceKm } from '@taxi/shared';

export class Coordinates {
  private constructor(
    public readonly lat: number,
    public readonly lng: number
  ) {}

  static create(lat: number, lng: number): Result<Coordinates, DomainValidationError> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return err(new DomainValidationError('Coordinates must be finite numbers'));
    }

    if (lat < -90 || lat > 90) {
      return err(new DomainValidationError(`Latitude ${lat} is outside the accepted range`));
    }

    if (lng < -180 || lng > 180) {
      return err(new DomainValidationError(`Longitude ${lng} is outside the accepted range`));
    }

    return ok(new Coordinates(lat, lng));
  }

  distanceTo(other: Coordinates) {
    return haversineDistanceKm(this.lat, this.lng, other.lat, other.lng);
  }
}

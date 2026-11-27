import { Coordinates } from '@/modules/rides/domain/value-objects/coordinates.vo';
import { geoConfigService } from '@/services/geo-config.service';
import type { DriverRecord } from '@/types/models.types';

export const rankDriversByDistance = (
  pickup: Coordinates,
  drivers: DriverRecord[],
  fallbackCenter = geoConfigService.getCachedMapCenter()
) =>
  drivers
    .map((driver) => {
      const currentCoordinates = Coordinates.create(
        driver.currentLat ?? fallbackCenter.lat,
        driver.currentLng ?? fallbackCenter.lng
      );

      if (!currentCoordinates.ok) {
        return {
          driver,
          distanceKm: Number.MAX_SAFE_INTEGER,
        };
      }

      return {
        driver,
        distanceKm: pickup.distanceTo(currentCoordinates.value),
      };
    })
    .sort((left, right) => left.distanceKm - right.distanceKm);

import { driversRepository } from '@/repositories/drivers.repository';
import { geoConfigService } from '@/services/geo-config.service';
import { haversineDistanceKm } from '@/utils/haversine';

export const allocateNearestDriver = async (pickupLat: number, pickupLng: number) => {
  const availableDrivers = await driversRepository.findAvailableForAllocation();
  const defaultCenter = geoConfigService.getCachedMapCenter();

  const rankedDrivers = availableDrivers
    .map((driver) => ({
      driver,
      distanceKm: haversineDistanceKm(
        driver.currentLat ?? defaultCenter.lat,
        driver.currentLng ?? defaultCenter.lng,
        pickupLat,
        pickupLng
      ),
    }))
    .sort((left, right) => left.distanceKm - right.distanceKm);

  return rankedDrivers[0];
};

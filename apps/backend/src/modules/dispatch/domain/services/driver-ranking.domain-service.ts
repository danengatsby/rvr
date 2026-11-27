import { Coordinates } from '@/modules/rides/domain/value-objects/coordinates.vo';
import { geoConfigService } from '@/services/geo-config.service';
import { mapsService } from '@/services/maps.service';
import type { DriverRecord } from '@/types/models.types';

export type DriverDispatchScoreBreakdown = {
  distanceKm: number;
  etaMin: number;
  proximity: number;
  eta: number;
  activeShift: number;
  freshness: number;
  rating: number;
  experience: number;
  profitability: number;
  corporatePriority: number;
  total: number;
};

export type RankedDispatchDriver = {
  driver: DriverRecord;
  hasActiveShift: boolean;
  score: DriverDispatchScoreBreakdown;
};

const ACTIVE_SHIFT_BONUS = 12;
const CORPORATE_PRIORITY_BONUS = 8;

const toMinutesSinceLastSeen = (timestamp?: string) => {
  if (!timestamp) {
    return Number.POSITIVE_INFINITY;
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.max(0, (Date.now() - date.getTime()) / 60_000);
};

const getFreshnessScore = (lastSeenAt?: string) => {
  const minutesSinceLastSeen = toMinutesSinceLastSeen(lastSeenAt);

  if (minutesSinceLastSeen <= 2) {
    return 10;
  }

  if (minutesSinceLastSeen <= 5) {
    return 7;
  }

  if (minutesSinceLastSeen <= 15) {
    return 3;
  }

  return 0;
};

const getProximityScore = (distanceKm: number) => Math.max(0, 46 - distanceKm * 6);

const getEtaScore = (etaMin: number) => Math.max(0, 32 - etaMin * 2);

const getRatingScore = (ratingAvg: number) => Math.max(0, Math.min(10, Number(ratingAvg) * 2));

const getExperienceScore = (totalRides: number) => Math.max(0, Math.min(8, Math.log10(Math.max(1, totalRides) + 1) * 4));

const getProfitabilityScore = (ridePrice: number | undefined, etaMin: number) => {
  if (!ridePrice || ridePrice <= 0) {
    return 0;
  }

  const valuePerPickupMinute = ridePrice / Math.max(etaMin, 5);
  return Math.max(0, Math.min(10, valuePerPickupMinute * 2));
};

const getCorporatePriorityScore = (corporateAccountId?: string) => (corporateAccountId ? CORPORATE_PRIORITY_BONUS : 0);

const getFallbackEtaMin = (distanceKm: number) => Math.max(2, Math.round((distanceKm / 24) * 60));

const estimatePickupEtaMin = async (origin: Coordinates, destination: Coordinates, distanceKm: number) => {
  try {
    const route = await mapsService.estimateRoute(
      { lat: origin.lat, lng: origin.lng },
      { lat: destination.lat, lng: destination.lng }
    );

    return Math.max(1, route.etaMin);
  } catch {
    return getFallbackEtaMin(distanceKm);
  }
};

export const rankDriversForDispatch = async (
  pickup: Coordinates,
  drivers: DriverRecord[],
  activeShiftDriverIds: Set<string>,
  options?: {
    ridePrice?: number;
    corporateAccountId?: string;
    fallbackCenter?: { lat: number; lng: number };
  }
): Promise<RankedDispatchDriver[]> => {
  const fallbackCenter = options?.fallbackCenter ?? geoConfigService.getCachedMapCenter();
  const corporatePriority = getCorporatePriorityScore(options?.corporateAccountId);

  const rankedDrivers = await Promise.all(
    drivers.map(async (driver) => {
      const currentCoordinates = Coordinates.create(
        driver.currentLat ?? fallbackCenter.lat,
        driver.currentLng ?? fallbackCenter.lng
      );
      const distanceKm = currentCoordinates.ok
        ? pickup.distanceTo(currentCoordinates.value)
        : Number.MAX_SAFE_INTEGER;
      const etaMin = currentCoordinates.ok
        ? await estimatePickupEtaMin(currentCoordinates.value, pickup, distanceKm)
        : Number.MAX_SAFE_INTEGER;
      const hasActiveShift = activeShiftDriverIds.has(driver.id);
      const proximity = getProximityScore(distanceKm);
      const eta = getEtaScore(etaMin);
      const activeShift = hasActiveShift ? ACTIVE_SHIFT_BONUS : 0;
      const freshness = getFreshnessScore(driver.lastSeenAt);
      const rating = getRatingScore(Number(driver.ratingAvg));
      const experience = getExperienceScore(driver.totalRides);
      const profitability = getProfitabilityScore(options?.ridePrice, etaMin);

      return {
        driver,
        hasActiveShift,
        score: {
          distanceKm,
          etaMin,
          proximity,
          eta,
          activeShift,
          freshness,
          rating,
          experience,
          profitability,
          corporatePriority,
          total: proximity + eta + activeShift + freshness + rating + experience + profitability + corporatePriority,
        },
      };
    })
  );

  return rankedDrivers.sort((leftCandidate, rightCandidate) => {
    if (rightCandidate.score.total !== leftCandidate.score.total) {
      return rightCandidate.score.total - leftCandidate.score.total;
    }

    if (leftCandidate.score.etaMin !== rightCandidate.score.etaMin) {
      return leftCandidate.score.etaMin - rightCandidate.score.etaMin;
    }

    if (leftCandidate.score.distanceKm !== rightCandidate.score.distanceKm) {
      return leftCandidate.score.distanceKm - rightCandidate.score.distanceKm;
    }

    return leftCandidate.driver.fullName.localeCompare(rightCandidate.driver.fullName);
  });
};

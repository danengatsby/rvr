import { DomainValidationError, ServiceUnavailableError } from '@/shared/domain/domain.error';
import { env } from '@/config/env';
import { haversineDistanceKm } from '@taxi/shared';
import type { LatLng, RouteEstimate } from '@/modules/rides/domain/ports';
import { geoConfigService } from '@/services/geo-config.service';
import { logger } from '@/utils/logger';

const GOOGLE_GEOCODE_ENDPOINT = 'https://maps.googleapis.com/maps/api/geocode/json';
// Routes API: the legacy Directions API can no longer be enabled on new Google Cloud projects.
const GOOGLE_ROUTES_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const hasConfiguredGoogleMapsKey = Boolean(
  env.GOOGLE_MAPS_API_KEY && env.GOOGLE_MAPS_API_KEY.trim() && env.GOOGLE_MAPS_API_KEY !== 'your-google-maps-key'
);
const allowSyntheticFallback = env.MAPS_ALLOW_SYNTHETIC_FALLBACK;

const hashAddress = (value: string) =>
  [...value].reduce((hash, character) => ((hash << 5) - hash + character.charCodeAt(0)) | 0, 0);

const roundTo = (value: number, decimals = 2) => Number(value.toFixed(decimals));

const fallbackGeocodeAddress = (address: string): LatLng => {
  const hash = Math.abs(hashAddress(address));
  const latOffset = ((hash % 1800) - 900) / 10_000;
  const lngOffset = (((Math.floor(hash / 1800) % 2200) - 1100) / 10_000) * 0.8;
  const defaultCenter = geoConfigService.getCachedMapCenter();

  return {
    lat: defaultCenter.lat + latOffset,
    lng: defaultCenter.lng + lngOffset,
  };
};

const fallbackEstimateRoute = (origin: LatLng, destination: LatLng): RouteEstimate => {
  const directDistanceKm = haversineDistanceKm(origin.lat, origin.lng, destination.lat, destination.lng);
  const roadDistanceKm = Math.max(1.2, roundTo(directDistanceKm * 1.28));
  const durationMin = Math.max(4, Math.round((roadDistanceKm / 22) * 60));

  return {
    distanceKm: roadDistanceKm,
    durationMin,
    etaMin: durationMin,
  };
};

const fetchJson = async (url: URL) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(env.MAPS_REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Maps provider request failed with status ${response.status}`);
  }

  return response.json() as Promise<Record<string, any>>;
};

const geocodeWithGoogle = async (address: string): Promise<LatLng> => {
  const url = new URL(GOOGLE_GEOCODE_ENDPOINT);
  url.searchParams.set('address', address);
  url.searchParams.set('key', env.GOOGLE_MAPS_API_KEY!);

  const payload = await fetchJson(url);

  if (payload.status === 'OK' && Array.isArray(payload.results) && payload.results.length > 0) {
    const location = payload.results[0]?.geometry?.location;

    if (typeof location?.lat === 'number' && typeof location?.lng === 'number') {
      return {
        lat: location.lat,
        lng: location.lng,
      };
    }
  }

  if (payload.status === 'ZERO_RESULTS') {
    throw new DomainValidationError(`Could not geocode address "${address}"`, 'ADDRESS_NOT_FOUND');
  }

  throw new Error(`Google geocoding failed with status ${payload.status ?? 'UNKNOWN'}`);
};

const toRouteWaypoint = (point: LatLng) => ({
  location: { latLng: { latitude: point.lat, longitude: point.lng } },
});

const estimateRouteWithGoogle = async (origin: LatLng, destination: LatLng): Promise<RouteEstimate> => {
  const response = await fetch(GOOGLE_ROUTES_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY!,
      // Only distance and duration: keeps the request in the cheapest Routes SKU.
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
    },
    body: JSON.stringify({
      origin: toRouteWaypoint(origin),
      destination: toRouteWaypoint(destination),
      travelMode: 'DRIVE',
      languageCode: 'ro',
      units: 'METRIC',
    }),
    signal: AbortSignal.timeout(env.MAPS_REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Google routes request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as Record<string, any>;
  const route = Array.isArray(payload.routes) ? payload.routes[0] : undefined;

  // No drivable route between the points: Google answers with an empty object.
  if (!route) {
    throw new DomainValidationError('Could not estimate route for the provided coordinates', 'ROUTE_NOT_FOUND');
  }

  const distanceMeters = Number(route.distanceMeters ?? 0);
  const durationSeconds = Number.parseInt(String(route.duration ?? '0'), 10);

  if (!Number.isFinite(distanceMeters) || !Number.isFinite(durationSeconds)) {
    throw new Error('Google routes response has no usable distance or duration');
  }

  const durationMin = Math.max(1, Math.round(durationSeconds / 60));

  return {
    distanceKm: roundTo(distanceMeters / 1000),
    durationMin,
    etaMin: durationMin,
  };
};

const throwMapsUnavailable = (
  operation: 'geocoding' | 'route estimation',
  context: Record<string, unknown>
): never => {
  logger.error(`Google Maps ${operation} is unavailable and synthetic fallback is disabled`, {
    nodeEnv: env.NODE_ENV,
    allowSyntheticFallback,
    ...context,
  });

  throw new ServiceUnavailableError(
    operation === 'geocoding' ? 'Maps geocoding is currently unavailable' : 'Maps route estimation is currently unavailable',
    'MAPS_PROVIDER_UNAVAILABLE'
  );
};

export const mapsService = {
  async geocodeAddress(address: string): Promise<LatLng> {
    if (!hasConfiguredGoogleMapsKey) {
      if (!allowSyntheticFallback) {
        return throwMapsUnavailable('geocoding', {
          address,
          reason: 'missing_google_maps_api_key',
        });
      }

      logger.warn('Google Maps geocoding key is missing, using synthetic fallback', {
        address,
        nodeEnv: env.NODE_ENV,
      });
      return fallbackGeocodeAddress(address);
    }

    try {
      return await geocodeWithGoogle(address);
    } catch (error) {
      if (error instanceof DomainValidationError) {
        throw error;
      }

      if (!allowSyntheticFallback) {
        return throwMapsUnavailable('geocoding', {
          address,
          error,
        });
      }

      logger.warn('Google geocoding failed, using synthetic fallback coordinates', {
        address,
        error,
        nodeEnv: env.NODE_ENV,
      });

      return fallbackGeocodeAddress(address);
    }
  },

  async estimateRoute(origin: LatLng, destination: LatLng): Promise<RouteEstimate> {
    if (!hasConfiguredGoogleMapsKey) {
      if (!allowSyntheticFallback) {
        return throwMapsUnavailable('route estimation', {
          origin,
          destination,
          reason: 'missing_google_maps_api_key',
        });
      }

      logger.warn('Google Maps directions key is missing, using synthetic fallback route estimate', {
        origin,
        destination,
        nodeEnv: env.NODE_ENV,
      });
      return fallbackEstimateRoute(origin, destination);
    }

    try {
      return await estimateRouteWithGoogle(origin, destination);
    } catch (error) {
      if (error instanceof DomainValidationError) {
        throw error;
      }

      if (!allowSyntheticFallback) {
        return throwMapsUnavailable('route estimation', {
          origin,
          destination,
          error,
        });
      }

      logger.warn('Google directions failed, using synthetic fallback route estimate', {
        origin,
        destination,
        error,
        nodeEnv: env.NODE_ENV,
      });

      return fallbackEstimateRoute(origin, destination);
    }
  },
};

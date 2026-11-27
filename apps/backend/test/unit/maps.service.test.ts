import { afterEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
  MAPS_ALLOW_SYNTHETIC_FALLBACK: process.env.MAPS_ALLOW_SYNTHETIC_FALLBACK,
  MAPS_REQUEST_TIMEOUT_MS: process.env.MAPS_REQUEST_TIMEOUT_MS,
};

const restoreEnv = () => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
      continue;
    }

    process.env[key] = value;
  }
};

const loadMapsService = async (overrides: Record<string, string | undefined>) => {
  restoreEnv();

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete process.env[key];
      continue;
    }

    process.env[key] = value;
  }

  vi.resetModules();

  return (await import('@/services/maps.service')).mapsService;
};

describe('mapsService', () => {
  afterEach(() => {
    restoreEnv();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('keeps the synthetic fallback enabled outside production when Google Maps is not configured', async () => {
    const mapsService = await loadMapsService({
      NODE_ENV: 'test',
      GOOGLE_MAPS_API_KEY: undefined,
      MAPS_ALLOW_SYNTHETIC_FALLBACK: undefined,
    });

    const coordinates = await mapsService.geocodeAddress('Strada Palat 1, Iasi');
    const routeEstimate = await mapsService.estimateRoute(
      { lat: 47.1585, lng: 27.6014 },
      { lat: 47.167, lng: 27.589 }
    );

    expect(coordinates).toEqual({
      lat: expect.any(Number),
      lng: expect.any(Number),
    });
    expect(routeEstimate.distanceKm).toBeGreaterThan(0);
    expect(routeEstimate.durationMin).toBeGreaterThan(0);
  });

  it('fails closed in production when the Google Maps key is missing', async () => {
    const mapsService = await loadMapsService({
      NODE_ENV: 'production',
      GOOGLE_MAPS_API_KEY: undefined,
      MAPS_ALLOW_SYNTHETIC_FALLBACK: undefined,
    });

    await expect(mapsService.geocodeAddress('Strada Palat 1, Iasi')).rejects.toMatchObject({
      code: 'MAPS_PROVIDER_UNAVAILABLE',
      statusCode: 503,
      message: 'Maps geocoding is currently unavailable',
    });
  });

  it('fails closed in production when the maps provider errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('upstream timeout');
      })
    );

    const mapsService = await loadMapsService({
      NODE_ENV: 'production',
      GOOGLE_MAPS_API_KEY: 'google-maps-live-key',
      MAPS_ALLOW_SYNTHETIC_FALLBACK: undefined,
    });

    await expect(
      mapsService.estimateRoute(
        { lat: 47.1585, lng: 27.6014 },
        { lat: 47.167, lng: 27.589 }
      )
    ).rejects.toMatchObject({
      code: 'MAPS_PROVIDER_UNAVAILABLE',
      statusCode: 503,
      message: 'Maps route estimation is currently unavailable',
    });
  });

  it('allows an explicit synthetic fallback override in production', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('upstream timeout');
      })
    );

    const mapsService = await loadMapsService({
      NODE_ENV: 'production',
      GOOGLE_MAPS_API_KEY: 'google-maps-live-key',
      MAPS_ALLOW_SYNTHETIC_FALLBACK: 'true',
    });

    const routeEstimate = await mapsService.estimateRoute(
      { lat: 47.1585, lng: 27.6014 },
      { lat: 47.167, lng: 27.589 }
    );

    expect(routeEstimate.distanceKm).toBeGreaterThan(0);
    expect(routeEstimate.durationMin).toBeGreaterThan(0);
  });
});

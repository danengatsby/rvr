import type { PlaceSuggestion, ResolvedPlace } from '@taxi/shared';
import { env } from '@/config/env';
import { DomainValidationError, ServiceUnavailableError } from '@/shared/domain/domain.error';
import { geoConfigService } from '@/services/geo-config.service';
import { logger } from '@/utils/logger';

// Places API (New). Session tokens group the keystrokes of one search with the final details
// lookup, which Google bills as a single session.
const AUTOCOMPLETE_ENDPOINT = 'https://places.googleapis.com/v1/places:autocomplete';
const PLACE_DETAILS_ENDPOINT = 'https://places.googleapis.com/v1/places';
const GEOCODE_ENDPOINT = 'https://maps.googleapis.com/maps/api/geocode/json';

const LOCATION_BIAS_RADIUS_M = 30_000;
const MAX_SUGGESTIONS = 6;
const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{10,300}$/;

const getApiKey = () => {
  const key = env.GOOGLE_MAPS_API_KEY?.trim();

  return key && key !== 'your-google-maps-key' ? key : undefined;
};

const unavailable = (operation: string, context: Record<string, unknown>): never => {
  logger.error(`Google Places ${operation} failed`, context);
  throw new ServiceUnavailableError('Address search is currently unavailable', 'MAPS_PROVIDER_UNAVAILABLE');
};

const requireApiKey = (operation: string) => getApiKey() ?? unavailable(operation, { reason: 'missing_google_maps_api_key' });

const requestJson = async (url: string, init: RequestInit, operation: string) => {
  let response: Response;

  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(env.MAPS_REQUEST_TIMEOUT_MS) });
  } catch (error) {
    return unavailable(operation, { error });
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, any>;

  if (!response.ok) {
    return unavailable(operation, { status: response.status, error: payload?.error?.message });
  }

  return payload;
};

/** Shows the place name too when Google's formatted address leaves it out (airports, malls…). */
const buildAddress = (displayName: string | undefined, formattedAddress: string) =>
  displayName && !formattedAddress.toLowerCase().startsWith(displayName.toLowerCase())
    ? `${displayName}, ${formattedAddress}`
    : formattedAddress;

export const placesService = {
  isConfigured() {
    return Boolean(getApiKey());
  },

  async autocomplete(input: string, sessionToken?: string, organizationId?: string): Promise<PlaceSuggestion[]> {
    const apiKey = requireApiKey('autocomplete');
    const center = geoConfigService.getCachedMapCenter(organizationId);
    const payload = await requestJson(
      AUTOCOMPLETE_ENDPOINT,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat',
        },
        body: JSON.stringify({
          input,
          sessionToken,
          languageCode: 'ro',
          includedRegionCodes: ['ro'],
          locationBias: {
            circle: {
              center: { latitude: center.lat, longitude: center.lng },
              radius: LOCATION_BIAS_RADIUS_M,
            },
          },
        }),
      },
      'autocomplete'
    );

    const suggestions: unknown[] = Array.isArray(payload.suggestions) ? payload.suggestions : [];

    return suggestions
      .map((suggestion) => (suggestion as Record<string, any>)?.placePrediction)
      .filter((prediction): prediction is Record<string, any> => typeof prediction?.placeId === 'string')
      .slice(0, MAX_SUGGESTIONS)
      .map((prediction) => ({
        placeId: prediction.placeId,
        mainText: prediction.structuredFormat?.mainText?.text ?? prediction.text?.text ?? '',
        secondaryText: prediction.structuredFormat?.secondaryText?.text,
      }))
      .filter((suggestion) => suggestion.mainText.length > 0);
  },

  async getPlace(placeId: string, sessionToken?: string): Promise<ResolvedPlace> {
    if (!PLACE_ID_PATTERN.test(placeId)) {
      throw new DomainValidationError('Invalid place id', 'PLACE_ID_INVALID');
    }

    const apiKey = requireApiKey('details');
    const url = new URL(`${PLACE_DETAILS_ENDPOINT}/${encodeURIComponent(placeId)}`);
    url.searchParams.set('languageCode', 'ro');

    if (sessionToken) {
      url.searchParams.set('sessionToken', sessionToken);
    }

    const payload = await requestJson(
      url.toString(),
      {
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'id,formattedAddress,location,displayName',
        },
      },
      'details'
    );

    const lat = payload.location?.latitude;
    const lng = payload.location?.longitude;

    if (typeof lat !== 'number' || typeof lng !== 'number' || typeof payload.formattedAddress !== 'string') {
      throw new DomainValidationError('The selected place has no usable address', 'ADDRESS_NOT_FOUND');
    }

    return {
      placeId,
      address: buildAddress(payload.displayName?.text, payload.formattedAddress),
      lat,
      lng,
    };
  },

  /** "Use my location": turns the phone's GPS position into a street address. */
  async reverseGeocode(lat: number, lng: number): Promise<ResolvedPlace> {
    const apiKey = requireApiKey('reverse geocoding');
    const url = new URL(GEOCODE_ENDPOINT);
    url.searchParams.set('latlng', `${lat},${lng}`);
    url.searchParams.set('language', 'ro');
    url.searchParams.set('result_type', 'street_address|premise|route');
    url.searchParams.set('key', apiKey);

    const payload = await requestJson(url.toString(), {}, 'reverse geocoding');

    if (payload.status === 'ZERO_RESULTS') {
      throw new DomainValidationError('No address found for this location', 'ADDRESS_NOT_FOUND');
    }

    const result = Array.isArray(payload.results) ? payload.results[0] : undefined;

    if (payload.status !== 'OK' || typeof result?.formatted_address !== 'string') {
      return unavailable('reverse geocoding', { status: payload.status });
    }

    // Keep the device position: it is more precise for pickup than the address's centroid.
    return { address: result.formatted_address, lat, lng };
  },
};

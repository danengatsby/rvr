import type { DispatchClientLookup, PlaceSuggestion, ResolvedPlace } from '@taxi/shared';
import { api } from './api-client';
import { toUserFacingError } from './api-helpers';

export type RidePriceEstimate = {
  price: number;
  distanceKm: number;
  durationMin: number;
  zoneName?: string;
};

export type PriceEstimateInput = {
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  promoCode?: string;
};

/** Phone-order helpers: caller lookup, address search and the fare quote. */
export const dispatchApi = {
  async lookupClient(phone: string): Promise<DispatchClientLookup> {
    try {
      const response = await api.get<{ data: DispatchClientLookup }>('/api/dispatch/clients/lookup', { params: { phone } });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut căuta clientul.');
    }
  },

  async searchPlaces(query: string, sessionToken: string): Promise<PlaceSuggestion[]> {
    try {
      const response = await api.get<{ data: PlaceSuggestion[] }>('/api/dispatch/places/autocomplete', {
        params: { q: query, sessionToken },
      });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Căutarea adreselor nu este disponibilă.');
    }
  },

  async resolvePlace(placeId: string, sessionToken: string): Promise<ResolvedPlace> {
    try {
      const response = await api.get<{ data: ResolvedPlace }>(`/api/dispatch/places/${encodeURIComponent(placeId)}`, {
        params: { sessionToken },
      });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut prelua adresa aleasă.');
    }
  },

  async estimatePrice(input: PriceEstimateInput): Promise<RidePriceEstimate> {
    try {
      const response = await api.get<{ data: RidePriceEstimate }>('/api/client/price-estimate', { params: input });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut calcula prețul.');
    }
  },
};

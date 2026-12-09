import axios from 'axios';
import { NETWORK_ERROR_MESSAGE_RO, resolveApiErrorMessage } from '@taxi/shared';
import type {
  ClientAppConfig,
  ClientCardPreauthorization,
  PlaceSuggestion,
  ResolvedPlace,
  ClientAuthSession,
  ClientRecord,
  ClientRideRecord,
  ClientSavedAddressRecord,
  InvoiceRecord,
  PaymentMethod,
  PaymentRecord,
  PublicRideTrackingState,
  RideRating,
} from '@taxi/shared';
import type { PublicMapConfig } from '@/types/api.types';
import { useAuthStore } from '@/store/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  withCredentials: true,
});

let refreshPromise: Promise<ClientAuthSession | null> | null = null;

const refreshClientSession = () => {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<{ data: ClientAuthSession }>('/api/client/auth/refresh')
      .then((response) => response.data.data)
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().session?.accessToken;

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// An expired or revoked session sends the client back to the phone login instead of
// leaving every screen failing.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = axios.isAxiosError(error)
      ? (error.config as (typeof error.config & { _clientRetry?: boolean }) | undefined)
      : undefined;

    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._clientRetry &&
      !originalRequest.url?.includes('/api/client/auth/refresh') &&
      !originalRequest.url?.includes('/api/client/auth/verify-otp')
    ) {
      originalRequest._clientRetry = true;
      const session = await refreshClientSession();
      if (session) {
        useAuthStore.getState().setSession(session);
        originalRequest.headers = originalRequest.headers ?? {};
        originalRequest.headers.Authorization = `Bearer ${session.accessToken}`;
        return api(originalRequest);
      }

      useAuthStore.getState().clearSession();
    }

    return Promise.reject(error);
  }
);

const toError = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return new Error(NETWORK_ERROR_MESSAGE_RO);
    }

    return new Error(resolveApiErrorMessage(error.response.data, error.response.status) ?? fallback);
  }

  return error instanceof Error ? error : new Error(fallback);
};

export type RideRouteInput = {
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  promoCode?: string;
};

export const apiService = {
  async restoreSession(): Promise<ClientAuthSession | null> {
    const session = await refreshClientSession();
    if (session) {
      useAuthStore.getState().setSession(session);
    }
    return session;
  },

  async logout(): Promise<void> {
    try {
      await refreshClient.post('/api/client/auth/logout');
    } finally {
      useAuthStore.getState().clearSession();
    }
  },

  async getConfig(): Promise<ClientAppConfig> {
    try {
      const response = await api.get<{ data: ClientAppConfig }>('/api/client/config');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca aplicația.');
    }
  },

  async searchPlaces(query: string, sessionToken: string): Promise<PlaceSuggestion[]> {
    try {
      const response = await api.get<{ data: PlaceSuggestion[] }>('/api/client/places/autocomplete', {
        params: { q: query, sessionToken },
      });
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Căutarea adreselor nu este disponibilă.');
    }
  },

  async resolvePlace(placeId: string, sessionToken: string): Promise<ResolvedPlace> {
    try {
      const response = await api.get<{ data: ResolvedPlace }>(`/api/client/places/${encodeURIComponent(placeId)}`, {
        params: { sessionToken },
      });
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut prelua adresa aleasă.');
    }
  },

  async reverseGeocode(lat: number, lng: number): Promise<ResolvedPlace> {
    try {
      const response = await api.get<{ data: ResolvedPlace }>('/api/client/places/reverse', { params: { lat, lng } });
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut afla adresa locației tale.');
    }
  },

  async preauthorizeCard(input: RideRouteInput): Promise<ClientCardPreauthorization> {
    try {
      const response = await api.post<{ data: ClientCardPreauthorization }>('/api/client/payments/preauthorize', input);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut pregăti plata cu cardul.');
    }
  },

  async savePushSubscription(subscription: PushSubscriptionJSON): Promise<void> {
    try {
      await api.post('/api/client/push/subscriptions', subscription);
    } catch (error) {
      throw toError(error, 'Nu am putut activa notificările.');
    }
  },

  async deletePushSubscription(endpoint: string): Promise<void> {
    try {
      await api.delete('/api/client/push/subscriptions', { data: { endpoint } });
    } catch (error) {
      throw toError(error, 'Nu am putut opri notificările.');
    }
  },

  async sendOtp(phone: string) {
    try {
      const response = await api.post<{ data: { ttlSeconds: number; debugCode?: string } }>('/api/client/auth/send-otp', { phone });
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut trimite codul OTP.');
    }
  },

  async verifyOtp(payload: {
    phone: string;
    code: string;
    name?: string;
    email?: string;
  }): Promise<ClientAuthSession> {
    try {
      const response = await api.post<{ data: ClientAuthSession }>('/api/client/auth/verify-otp', payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut verifica codul OTP.');
    }
  },

  async getProfile(): Promise<ClientRecord> {
    try {
      const response = await api.get<{ data: ClientRecord }>('/api/client/profile');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca profilul.');
    }
  },

  async getMapConfig(): Promise<PublicMapConfig> {
    try {
      const response = await api.get<{ data: PublicMapConfig }>('/api/map-config');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca configurația publică a hărții.');
    }
  },

  async getSavedAddresses(): Promise<ClientSavedAddressRecord[]> {
    try {
      const response = await api.get<{ data: ClientSavedAddressRecord[] }>('/api/client/saved-addresses');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca adresele favorite.');
    }
  },

  async createSavedAddress(payload: {
    label: string;
    address: string;
    lat?: number;
    lng?: number;
  }): Promise<ClientSavedAddressRecord> {
    try {
      const response = await api.post<{ data: ClientSavedAddressRecord }>('/api/client/saved-addresses', payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut salva adresa favorită.');
    }
  },

  async useSavedAddress(savedAddressId: string): Promise<ClientSavedAddressRecord> {
    try {
      const response = await api.post<{ data: ClientSavedAddressRecord }>(`/api/client/saved-addresses/${savedAddressId}/use`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut marca adresa favorită ca folosită.');
    }
  },

  async deleteSavedAddress(savedAddressId: string): Promise<{ id: string }> {
    try {
      const response = await api.delete<{ data: { id: string } }>(`/api/client/saved-addresses/${savedAddressId}`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut șterge adresa favorită.');
    }
  },

  async getPriceEstimate(params: RideRouteInput) {
    try {
      const response = await api.get<{
        data: {
          distanceKm: number;
          durationMin: number;
          price: number;
          priceBeforeDiscount: number;
          promoDiscount: number;
          zoneName?: string;
          appliedPricingRules: string[];
        };
      }>('/api/client/price-estimate', { params });
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut calcula estimarea.');
    }
  },

  async createRide(
    payload: RideRouteInput & {
      notes?: string;
      paymentMethod?: PaymentMethod;
      paymentIntentId?: string;
      name?: string;
      email?: string;
    }
  ): Promise<ClientRideRecord> {
    try {
      const response = await api.post<{ data: ClientRideRecord }>('/api/client/rides', payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut crea cursa.');
    }
  },

  async getRideHistory(): Promise<ClientRideRecord[]> {
    try {
      const response = await api.get<{ data: ClientRideRecord[] }>('/api/client/rides/history');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca istoricul curselor.');
    }
  },

  async cancelRide(rideId: string): Promise<ClientRideRecord> {
    try {
      const response = await api.post<{ data: ClientRideRecord }>(`/api/client/rides/${rideId}/cancel`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut anula cursa.');
    }
  },

  async getRideTrackingState(rideId: string): Promise<PublicRideTrackingState> {
    try {
      const response = await api.get<{ data: PublicRideTrackingState }>(`/api/client/rides/${rideId}/tracking`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca tracking-ul cursei.');
    }
  },

  async submitRideRating(rideId: string, payload: { score: number; comment?: string }): Promise<RideRating> {
    try {
      const response = await api.post<{ data: RideRating }>(`/api/client/rides/${rideId}/rating`, payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut trimite evaluarea cursei.');
    }
  },

  async createPaymentIntent(rideId: string, receiptEmail?: string): Promise<{ clientSecret: string }> {
    try {
      const normalizedReceiptEmail = receiptEmail?.trim();
      const response = await api.post<{ data: { clientSecret: string } }>(
        `/api/client/rides/${rideId}/payment-intent`,
        normalizedReceiptEmail ? { receiptEmail: normalizedReceiptEmail } : {}
      );
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut inițializa plata cu cardul.');
    }
  },

  async getRidePayment(rideId: string): Promise<PaymentRecord | null> {
    try {
      const response = await api.get<{ data: PaymentRecord | null }>(`/api/client/rides/${rideId}/payment`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca detaliile plății pentru această cursă.');
    }
  },

  async syncRidePayment(rideId: string): Promise<PaymentRecord> {
    try {
      const response = await api.post<{ data: PaymentRecord }>(`/api/client/rides/${rideId}/payment/sync`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut sincroniza plata cu Stripe.');
    }
  },

  async getInvoices(): Promise<InvoiceRecord[]> {
    try {
      const response = await api.get<{ data: InvoiceRecord[] }>('/api/client/invoices');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca facturile.');
    }
  },
};

import axios from 'axios';
import { NETWORK_ERROR_MESSAGE_RO, resolveApiErrorMessage } from '@taxi/shared';
import type { AuthSession, DemoLoginOptions, DriverRecord, LoginPayload, NotificationRecord, RideRecord } from '@taxi/shared';
import { useAuthStore } from '@/store/authStore';
import type { PushSubscriptionPayload } from '@/services/push-notifications';

const baseURL = import.meta.env.VITE_API_URL ?? '';

const api = axios.create({
  baseURL,
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL,
  withCredentials: true,
});

type ActiveRideResponse = {
  ride: RideRecord | null;
  offerExpiresAt?: string;
};

type PushConfigResponse = {
  enabled: boolean;
  publicKey?: string;
};

type DriverLocationPayload = {
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  accuracyM?: number;
  timestamp: string;
};

let refreshPromise: Promise<AuthSession | null> | null = null;

const toErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return new Error(NETWORK_ERROR_MESSAGE_RO);
    }

    return new Error(resolveApiErrorMessage(error.response.data, error.response.status) ?? fallback);
  }

  return error instanceof Error ? error : new Error(fallback);
};

const refreshAccessToken = async () => {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<{ data: AuthSession }>('/api/auth/refresh')
      .then((response) => response.data.data)
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
};

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      const session = await refreshAccessToken();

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

export const apiService = {
  async restoreSession(): Promise<AuthSession | null> {
    return refreshAccessToken();
  },

  async getDemoOptions(): Promise<DemoLoginOptions> {
    const response = await api.get<{ data: DemoLoginOptions }>('/api/auth/demo-options');
    return response.data.data;
  },

  async demoDriverLogin(): Promise<AuthSession> {
    try {
      const response = await api.post<{ data: AuthSession }>('/api/auth/demo-driver-login');
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Autentificarea demo pentru șofer a eșuat.');
    }
  },

  async login(payload: LoginPayload): Promise<AuthSession> {
    try {
      const response = await api.post<{ data: AuthSession }>('/api/auth/login', payload);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Autentificarea a eșuat.');
    }
  },

  async logout(): Promise<void> {
    try {
      await api.post('/api/auth/logout');
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut închide sesiunea.');
    }
  },

  async getDriverProfile(): Promise<DriverRecord> {
    try {
      const response = await api.get<{ data: DriverRecord }>('/api/driver/me');
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut încărca profilul șoferului.');
    }
  },

  async getActiveRide(): Promise<ActiveRideResponse> {
    try {
      const response = await api.get<{ data: ActiveRideResponse }>('/api/driver/active-ride');
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut încărca cursa activă.');
    }
  },

  async sendDriverLocation(payload: DriverLocationPayload) {
    try {
      const response = await api.post('/api/driver/location', payload);
      return response.data.data as { id: string };
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut publica locația curentă a șoferului.');
    }
  },

  async sendDriverLocationBatch(payload: DriverLocationPayload[]) {
    try {
      const response = await api.post<{ data: { processedCount: number } }>('/api/driver/location/batch', payload);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut sincroniza locațiile salvate offline.');
    }
  },

  async setAvailability(status: 'DISPONIBIL' | 'OFFLINE'): Promise<DriverRecord> {
    try {
      const response = await api.put<{ data: DriverRecord }>('/api/driver/availability', { status });
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut actualiza disponibilitatea șoferului.');
    }
  },

  async getPushConfig(): Promise<PushConfigResponse> {
    try {
      const response = await api.get<{ data: PushConfigResponse }>('/api/driver/push/config');
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut încărca configurația pentru push notifications.');
    }
  },

  async savePushSubscription(payload: PushSubscriptionPayload): Promise<void> {
    try {
      await api.post('/api/driver/push/subscriptions', payload);
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut salva subscription-ul push.');
    }
  },

  async deletePushSubscription(endpoint: string): Promise<void> {
    try {
      await api.delete('/api/driver/push/subscriptions', {
        data: {
          endpoint,
        },
      });
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut elimina subscription-ul push.');
    }
  },

  async acceptRide(rideId: string): Promise<RideRecord> {
    try {
      const response = await api.post<{ data: RideRecord }>(`/api/driver/rides/${rideId}/accept`);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut accepta cursa.');
    }
  },

  async rejectRide(rideId: string): Promise<RideRecord> {
    try {
      const response = await api.post<{ data: RideRecord }>(`/api/driver/rides/${rideId}/reject`);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut respinge cursa.');
    }
  },

  async markArrived(rideId: string): Promise<RideRecord> {
    try {
      const response = await api.post<{ data: RideRecord }>(`/api/driver/rides/${rideId}/arrived`);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut anunța sosirea.');
    }
  },

  async startRide(rideId: string): Promise<RideRecord> {
    try {
      const response = await api.post<{ data: RideRecord }>(`/api/driver/rides/${rideId}/start`);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut porni cursa.');
    }
  },

  async completeRide(rideId: string): Promise<RideRecord> {
    try {
      const response = await api.post<{ data: RideRecord }>(`/api/driver/rides/${rideId}/complete`);
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut finaliza cursa.');
    }
  },

  async getNotifications(limit = 10): Promise<NotificationRecord[]> {
    try {
      const response = await api.get<{ data: NotificationRecord[] }>('/api/notifications', {
        params: { limit },
      });
      return response.data.data;
    } catch (error) {
      throw toErrorMessage(error, 'Nu am putut încărca notificările.');
    }
  },
};

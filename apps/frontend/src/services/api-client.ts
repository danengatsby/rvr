import axios from 'axios';
import { useAuthStore } from '@/store/authStore';
import type { AuthSession } from '@/types/auth.types';

const baseURL = import.meta.env.VITE_API_URL ?? '';
const tenantSlugStorageKey = 'taxi-tenant-slug';

export const api = axios.create({
  baseURL,
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL,
  withCredentials: true,
});

export const readStoredTenantSlug = () => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  try {
    const storedValue = window.localStorage.getItem(tenantSlugStorageKey)?.trim().toLowerCase();
    return storedValue || undefined;
  } catch {
    return undefined;
  }
};

export const persistTenantSlug = (tenantSlug?: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    if (tenantSlug?.trim()) {
      window.localStorage.setItem(tenantSlugStorageKey, tenantSlug.trim().toLowerCase());
      return;
    }

    window.localStorage.removeItem(tenantSlugStorageKey);
  } catch {
    // Ignore storage failures and continue with in-memory session only.
  }
};

let refreshPromise: Promise<AuthSession | null> | null = null;

export const refreshAccessToken = async () => {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<{ data: AuthSession }>('/api/auth/refresh')
      .then((response) => {
        persistTenantSlug(response.data.data.user.organizationSlug);
        return response.data.data;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
};

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  config.headers = config.headers ?? {};
  const headers = config.headers as Record<string, string>;

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (headers['x-tenant-slug'] === undefined) {
    const tenantSlug = useAuthStore.getState().user?.organizationSlug ?? readStoredTenantSlug();

    if (tenantSlug) {
      headers['x-tenant-slug'] = tenantSlug;
    }
  }

  return config;
});

refreshClient.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};
  const headers = config.headers as Record<string, string>;

  if (headers['x-tenant-slug'] === undefined) {
    const tenantSlug = useAuthStore.getState().user?.organizationSlug ?? readStoredTenantSlug();

    if (tenantSlug) {
      headers['x-tenant-slug'] = tenantSlug;
    }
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
        persistTenantSlug(session.user.organizationSlug);
        useAuthStore.getState().setSession(session);
        originalRequest.headers = originalRequest.headers ?? {};
        originalRequest.headers.Authorization = `Bearer ${session.accessToken}`;
        if (!('x-tenant-slug' in originalRequest.headers) && session.user.organizationSlug) {
          originalRequest.headers['x-tenant-slug'] = session.user.organizationSlug;
        }

        return api(originalRequest);
      }

      useAuthStore.getState().clearSession();
    }

    return Promise.reject(error);
  }
);

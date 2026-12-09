import axios from 'axios';
import type {
  AuthSession,
  LoginPayload,
  OrganizationStats,
  OrganizationSummary,
  SuperAdminBillingEntry,
  SuperAdminSystemHealth,
} from '@taxi/shared';
import { useAuthStore } from '@/store/authStore';

const baseURL = import.meta.env.VITE_API_URL ?? '';

const api = axios.create({
  baseURL,
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL,
  withCredentials: true,
});

const toError = (error: unknown, fallback: string) => {
  if (axios.isAxiosError<{ message?: string; code?: string }>(error)) {
    return new Error(error.response?.data?.message ?? error.response?.data?.code ?? error.message ?? fallback);
  }

  return error instanceof Error ? error : new Error(fallback);
};

let refreshPromise: Promise<AuthSession | null> | null = null;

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

  async login(payload: LoginPayload): Promise<AuthSession> {
    try {
      const response = await api.post<{ data: AuthSession }>('/api/auth/login', payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Autentificarea a eșuat.');
    }
  },

  async demoSuperAdminLogin(): Promise<AuthSession> {
    try {
      const response = await api.post<{ data: AuthSession }>('/api/auth/demo-super-admin-login');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Autentificarea demo pentru super-admin a eșuat.');
    }
  },

  async logout(): Promise<void> {
    try {
      await api.post('/api/auth/logout');
    } catch (error) {
      throw toError(error, 'Nu am putut închide sesiunea.');
    }
  },

  async getOrganizations(): Promise<OrganizationSummary[]> {
    try {
      const response = await api.get<{ data: OrganizationSummary[] }>('/api/organizations');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca organizațiile.');
    }
  },

  async createOrganization(payload: {
    name: string;
    slug: string;
    timezone?: string;
    plan: OrganizationSummary['plan'];
    billingEmail?: string;
  }): Promise<OrganizationSummary> {
    try {
      const response = await api.post<{ data: OrganizationSummary }>('/api/organizations', payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut crea organizația.');
    }
  },

  async getOrganization(organizationId: string): Promise<OrganizationSummary> {
    try {
      const response = await api.get<{ data: OrganizationSummary }>(`/api/organizations/${organizationId}`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca organizația.');
    }
  },

  async updateOrganization(
    organizationId: string,
    payload: {
      name?: string;
      slug?: string;
      timezone?: string;
      plan?: OrganizationSummary['plan'];
      billingEmail?: string;
    }
  ): Promise<OrganizationSummary> {
    try {
      const response = await api.put<{ data: OrganizationSummary }>(`/api/organizations/${organizationId}`, payload);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut actualiza organizația.');
    }
  },

  async suspendOrganization(organizationId: string): Promise<OrganizationSummary> {
    try {
      const response = await api.post<{ data: OrganizationSummary }>(`/api/organizations/${organizationId}/suspend`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut suspenda organizația.');
    }
  },

  async archiveOrganization(organizationId: string): Promise<OrganizationSummary> {
    try {
      const response = await api.delete<{ data: OrganizationSummary }>(`/api/organizations/${organizationId}`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut arhiva organizația.');
    }
  },

  async getOrganizationStats(organizationId: string): Promise<OrganizationStats> {
    try {
      const response = await api.get<{ data: OrganizationStats }>(`/api/organizations/${organizationId}/stats`);
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca statisticile organizației.');
    }
  },

  async getBillingOverview(): Promise<SuperAdminBillingEntry[]> {
    try {
      const response = await api.get<{ data: SuperAdminBillingEntry[] }>('/api/super-admin/billing');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca overview-ul de billing.');
    }
  },

  async getSystemHealth(): Promise<SuperAdminSystemHealth> {
    try {
      const response = await api.get<{ data: SuperAdminSystemHealth }>('/api/super-admin/system-health');
      return response.data.data;
    } catch (error) {
      throw toError(error, 'Nu am putut încărca starea sistemului.');
    }
  },
};

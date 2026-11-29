import type { AuthSession, LoginPayload } from '@/types/auth.types';
import type { DemoLoginOptions, TenantRegistrationInput } from '@taxi/shared';
import { api, persistTenantSlug, readStoredTenantSlug, refreshAccessToken } from './api-client';
import { toUserFacingError } from './api-helpers';

export const authApi = {
  getPersistedTenantSlug() {
    return readStoredTenantSlug();
  },

  async restoreSession(): Promise<AuthSession | null> {
    return refreshAccessToken();
  },

  async getDemoOptions(): Promise<DemoLoginOptions> {
    const response = await api.get<{ data: DemoLoginOptions }>('/api/auth/demo-options');
    return response.data.data;
  },
  async demoLogin(): Promise<AuthSession> {
    try {
      const response = await api.post<{ data: AuthSession }>(
        '/api/auth/demo-login',
        undefined,
        { headers: { 'x-tenant-slug': '' } }
      );
      persistTenantSlug(response.data.data.user.organizationSlug);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Autentificarea demo a eșuat.');
    }
  },

  async login(payload: LoginPayload): Promise<AuthSession> {
    try {
      const tenantSlug = payload.organizationSlug?.trim().toLowerCase() || readStoredTenantSlug();
      const response = await api.post<{ data: AuthSession }>(
        '/api/auth/login',
        payload,
        {
          headers: {
            'x-tenant-slug': tenantSlug ?? '',
          },
        }
      );
      persistTenantSlug(response.data.data.user.organizationSlug ?? tenantSlug);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Autentificarea a eșuat.');
    }
  },

  async registerOrganization(payload: TenantRegistrationInput): Promise<AuthSession> {
    try {
      const response = await api.post<{ data: AuthSession }>(
        '/api/auth/register-organization',
        payload,
        {
          headers: {
            'x-tenant-slug': '',
          },
        }
      );
      persistTenantSlug(response.data.data.user.organizationSlug ?? payload.organizationSlug);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Autentificarea a eșuat.');
    }
  },

  async logout(): Promise<void> {
    try {
      await api.post('/api/auth/logout');
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut închide sesiunea.');
    }
  },
};

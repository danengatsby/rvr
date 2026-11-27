import { api } from './api-client';
import { toUserFacingError } from './api-helpers';
import type { CurrentTenantSettings, TenantSettingsUpdateSchema } from '@taxi/shared';

export const tenantApi = {
  async getCurrentTenantSettings(): Promise<CurrentTenantSettings> {
    try {
      const response = await api.get<{ data: CurrentTenantSettings }>('/api/tenant/settings');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca setările organizației curente.');
    }
  },

  async updateCurrentTenantSettings(payload: TenantSettingsUpdateSchema): Promise<CurrentTenantSettings> {
    try {
      const response = await api.put<{ data: CurrentTenantSettings }>('/api/tenant/settings', payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva setările organizației.');
    }
  },
};

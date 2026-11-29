import type { DashboardSummary, PublicMapConfig } from '@/types/api.types';
import type { AppNotification } from '@/types/notification.types';
import { authApi } from './auth.api';
import { dispatchApi } from './dispatch.api';
import { api } from './api-client';
import { driversApi } from './drivers.api';
import { fleetApi } from './fleet.api';
import { toUserFacingError } from './api-helpers';
import { reportsApi } from './reports.api';
import { ridesApi } from './rides.api';
import { tenantApi } from './tenant.api';
import type {
  AuditLogEntry,
  DispatchOverview,
  Shift,
  ShiftTemplate,
  SuperAdminCommercialOverview,
  SuperAdminCommercialProfile,
  SuperAdminCommercialUpdateInput,
  SuperAdminStripeBillingSession,
  SuperAdminSubscriptionPreview,
  SuperAdminSubscriptionPreviewInput,
  SuperAdminSubscriptionSyncInput,
} from '@taxi/shared';

type ShiftTemplatePayload = {
  name: string;
  startHour: number;
  endHour: number;
  daysOfWeek: number[];
  minDrivers: number;
};

type ShiftMutationPayload = {
  driverId: string;
  vehicleId?: string | null;
  templateId?: string | null;
  startTime: string;
  endTime: string;
  notes?: string;
  status?: string;
};

type ShiftFilters = {
  driverId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
};

type AuditLogFilters = {
  action?: string;
  entityType?: string;
  userId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
};

type AuditLogListResponse = {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
};

export const apiService = {
  ...authApi,
  ...dispatchApi,

  async getDashboardSummary(): Promise<DashboardSummary> {
    try {
      const response = await api.get<{ data: DashboardSummary }>('/api/dashboard/summary');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca dashboard-ul operațional.');
    }
  },

  async getDispatchOverview(): Promise<DispatchOverview> {
    try {
      const response = await api.get<{ data: DispatchOverview }>('/api/dispatch/overview');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca overview-ul operațional din dispecerat.');
    }
  },

  async getMapConfig(): Promise<PublicMapConfig> {
    try {
      const response = await api.get<{ data: PublicMapConfig }>('/api/map-config');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca configurația hărții pentru organizația curentă.');
    }
  },

  async getNotifications(limit = 10): Promise<AppNotification[]> {
    try {
      const response = await api.get<{ data: AppNotification[] }>('/api/notifications', {
        params: { limit },
      });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca notificările.');
    }
  },

  async markAllNotificationsRead(): Promise<number> {
    try {
      const response = await api.post<{ data: { updatedCount: number } }>('/api/notifications/read-all');
      return response.data.data.updatedCount;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut marca notificările ca citite.');
    }
  },

  ...fleetApi,
  ...tenantApi,

  async getSuperAdminCommercialOverview(): Promise<SuperAdminCommercialOverview> {
    try {
      const response = await api.get<{ data: SuperAdminCommercialOverview }>('/api/super-admin/commercial-overview');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca overview-ul comercial SaaS.');
    }
  },

  async getSuperAdminCommercialProfile(organizationId: string): Promise<SuperAdminCommercialProfile> {
    try {
      const response = await api.get<{ data: SuperAdminCommercialProfile }>(
        `/api/super-admin/organizations/${organizationId}/commercial-profile`
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca profilul comercial al organizației selectate.');
    }
  },

  async updateSuperAdminCommercialProfile(
    organizationId: string,
    payload: SuperAdminCommercialUpdateInput
  ): Promise<SuperAdminCommercialProfile> {
    try {
      const response = await api.put<{ data: SuperAdminCommercialProfile }>(
        `/api/super-admin/organizations/${organizationId}/commercial-profile`,
        payload
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva profilul comercial al organizației.');
    }
  },

  async previewSuperAdminSubscriptionChange(
    organizationId: string,
    payload: SuperAdminSubscriptionPreviewInput
  ): Promise<SuperAdminSubscriptionPreview> {
    try {
      const response = await api.post<{ data: SuperAdminSubscriptionPreview }>(
        `/api/super-admin/organizations/${organizationId}/subscription/preview`,
        payload
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut calcula preview-ul comercial pentru abonament.');
    }
  },

  async createSuperAdminSubscriptionCheckoutSession(
    organizationId: string,
    returnUrl: string
  ): Promise<SuperAdminStripeBillingSession> {
    try {
      const response = await api.post<{ data: SuperAdminStripeBillingSession }>(
        `/api/super-admin/organizations/${organizationId}/subscription/checkout-session`,
        {
          returnUrl,
        }
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut porni checkout-ul Stripe pentru abonament.');
    }
  },

  async createSuperAdminSubscriptionBillingPortalSession(
    organizationId: string,
    returnUrl: string
  ): Promise<SuperAdminStripeBillingSession> {
    try {
      const response = await api.post<{ data: SuperAdminStripeBillingSession }>(
        `/api/super-admin/organizations/${organizationId}/subscription/billing-portal`,
        {
          returnUrl,
        }
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut deschide Billing Portal pentru organizația selectată.');
    }
  },

  async syncSuperAdminSubscription(
    organizationId: string,
    payload: SuperAdminSubscriptionSyncInput = {}
  ): Promise<SuperAdminCommercialProfile> {
    try {
      const response = await api.post<{ data: SuperAdminCommercialProfile }>(
        `/api/super-admin/organizations/${organizationId}/subscription/sync`,
        payload
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut sincroniza starea abonamentului Stripe.');
    }
  },

  ...driversApi,
  ...ridesApi,

  async getShiftTemplates(): Promise<ShiftTemplate[]> {
    try {
      const response = await api.get<{ data: ShiftTemplate[] }>('/api/shifts/templates');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca template-urile de ture.');
    }
  },

  async createShiftTemplate(payload: ShiftTemplatePayload): Promise<ShiftTemplate> {
    try {
      const response = await api.post<{ data: ShiftTemplate }>('/api/shifts/templates', payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva template-ul de tură.');
    }
  },

  async getShifts(params?: ShiftFilters): Promise<Shift[]> {
    try {
      const response = await api.get<{ data: Shift[] }>('/api/shifts', { params });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca turele planificate.');
    }
  },

  async createShift(payload: ShiftMutationPayload): Promise<Shift> {
    try {
      const response = await api.post<{ data: Shift }>('/api/shifts', payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut programa tura.');
    }
  },

  async updateShift(shiftId: string, payload: ShiftMutationPayload): Promise<Shift> {
    try {
      const response = await api.put<{ data: Shift }>(`/api/shifts/${shiftId}`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut actualiza tura selectată.');
    }
  },

  async deleteShift(shiftId: string): Promise<void> {
    try {
      await api.delete(`/api/shifts/${shiftId}`);
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut șterge tura selectată.');
    }
  },

  async checkInShift(shiftId: string): Promise<Shift> {
    try {
      const response = await api.post<{ data: Shift }>(`/api/shifts/${shiftId}/check-in`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut porni tura.');
    }
  },

  async checkOutShift(shiftId: string): Promise<Shift> {
    try {
      const response = await api.post<{ data: Shift }>(`/api/shifts/${shiftId}/check-out`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut închide tura.');
    }
  },

  async getAuditLogs(params?: AuditLogFilters): Promise<AuditLogListResponse> {
    try {
      const response = await api.get<{ data: AuditLogListResponse }>('/api/audit-logs', { params });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca jurnalul de audit.');
    }
  },

  ...reportsApi,
};

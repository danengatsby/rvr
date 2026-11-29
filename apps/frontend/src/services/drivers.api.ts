import type { Driver, DriverDocument } from '@/types/driver.types';
import { api } from './api-client';
import {
  buildPaginationConfig,
  normalizeCollection,
  normalizeDriverPayload,
  type PaginationParams,
  toUserFacingError,
} from './api-helpers';
import type {
  CreateDriverRequest,
  DriverOnboardingDraftRequest,
  DriverOnboardingReviewInput,
  DriverOnboardingStatusResponse,
  DriverRatingSummary,
  RideRating,
  UpdateDriverRequest,
} from '@taxi/shared';

export const driversApi = {
  async getDrivers(params?: PaginationParams): Promise<Driver[]> {
    try {
      const response = await api.get<{ data: Driver[] | { items: Driver[] } }>(
        '/api/drivers',
        buildPaginationConfig(params)
      );
      return normalizeCollection(response.data.data);
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca șoferii.');
    }
  },

  async createDriverOnboarding(payload: CreateDriverRequest): Promise<Driver> {
    try {
      const response = await api.post<{ data: Driver }>('/api/drivers/onboard', payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut crea dosarul de înrolare pentru șofer.');
    }
  },

  async getDriverOnboardingStatus(driverId: string): Promise<DriverOnboardingStatusResponse> {
    try {
      const response = await api.get<{ data: DriverOnboardingStatusResponse }>(`/api/drivers/${driverId}/onboarding-status`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca statusul dosarului de înrolare.');
    }
  },

  async updateDriverOnboarding(
    driverId: string,
    payload: DriverOnboardingDraftRequest
  ): Promise<Driver> {
    try {
      const response = await api.patch<{ data: Driver }>(`/api/drivers/${driverId}/onboarding`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva progresul dosarului de înrolare.');
    }
  },

  async getPendingReviewDrivers(): Promise<Driver[]> {
    try {
      const response = await api.get<{ data: Driver[] }>('/api/drivers/pending-review');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca șoferii în așteptare pentru verificare.');
    }
  },

  async getAvailableDrivers(): Promise<Driver[]> {
    try {
      const response = await api.get<{ data: Driver[] }>('/api/drivers/available');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca șoferii disponibili pentru reasignare.');
    }
  },

  async updateDriver(driverId: string, payload: UpdateDriverRequest): Promise<Driver> {
    try {
      const response = await api.put<{ data: Driver }>(`/api/drivers/${driverId}`, normalizeDriverPayload(payload));
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva profilul șoferului.');
    }
  },

  async generateDriversReportPdf(): Promise<Blob> {
    try {
      const response = await api.get<Blob>('/api/drivers/report/pdf', {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut genera raportul PDF al șoferilor.');
    }
  },

  async generateDriverReportPdf(driverId: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`/api/drivers/${driverId}/report/pdf`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut genera fișa PDF a șoferului selectat.');
    }
  },

  async uploadDriverAvatar(driverId: string, payload: FormData): Promise<Driver> {
    try {
      const response = await api.post<{ data: Driver }>(`/api/drivers/${driverId}/avatar`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva avatarul șoferului.');
    }
  },

  async downloadDriverAvatar(driverId: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`/api/drivers/${driverId}/avatar/file`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut deschide avatarul șoferului.');
    }
  },

  async uploadDriverDocument(driverId: string, payload: FormData): Promise<Driver> {
    try {
      const response = await api.post<{ data: Driver }>(`/api/drivers/${driverId}/documents`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva documentul în recordul șoferului.');
    }
  },

  async uploadDriverOnboardingDocument(driverId: string, payload: FormData): Promise<DriverDocument> {
    try {
      const response = await api.post<{ data: DriverDocument }>(`/api/drivers/${driverId}/documents`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva documentul de înrolare al șoferului.');
    }
  },

  async downloadDriverDocument(driverId: string, documentId: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`/api/drivers/${driverId}/documents/${documentId}/file`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut deschide documentul șoferului.');
    }
  },

  async previewDriverDocument(driverId: string, documentId: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`/api/drivers/${driverId}/documents/${documentId}/preview`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca previzualizarea documentului șoferului.');
    }
  },

  async assignDriverVehicle(driverId: string, vehicleId: string): Promise<Driver> {
    try {
      const response = await api.post<{ data: Driver }>(`/api/drivers/${driverId}/vehicle`, { vehicleId });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut aloca vehiculul pentru înrolare.');
    }
  },

  async reviewDriver(driverId: string, payload: DriverOnboardingReviewInput): Promise<{ ok: true }> {
    try {
      const response = await api.post<{ data: { ok: true } }>(`/api/drivers/${driverId}/review`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva decizia de verificare pentru șofer.');
    }
  },

  async activateDriver(driverId: string): Promise<Driver> {
    try {
      const response = await api.post<{ data: Driver }>(`/api/drivers/${driverId}/activate`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut activa contul șoferului.');
    }
  },

  async deactivateDriver(driverId: string): Promise<Driver> {
    try {
      const response = await api.post<{ data: Driver }>(`/api/drivers/${driverId}/deactivate`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut dezactiva contul șoferului.');
    }
  },

  async archiveDriver(driverId: string): Promise<Driver> {
    try {
      const response = await api.delete<{ data: Driver }>(`/api/drivers/${driverId}`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut arhiva șoferul.');
    }
  },

  async getDriverRatings(driverId: string): Promise<RideRating[]> {
    try {
      const response = await api.get<{ data: RideRating[] }>(`/api/drivers/${driverId}/ratings`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca evaluările șoferului.');
    }
  },

  async getDriverRatingSummary(driverId: string): Promise<DriverRatingSummary> {
    try {
      const response = await api.get<{ data: DriverRatingSummary }>(`/api/drivers/${driverId}/rating-summary`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca sumarul evaluărilor pentru șofer.');
    }
  },
};

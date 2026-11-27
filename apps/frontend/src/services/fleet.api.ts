import type { Vehicle } from '@/types/vehicle.types';
import { api } from './api-client';
import {
  buildPaginationConfig,
  normalizeCollection,
  normalizeVehiclePayload,
  type PaginationParams,
  toUserFacingError,
} from './api-helpers';
import type { CreateVehicleRequest, UpdateVehicleRequest } from '@taxi/shared';

export const fleetApi = {
  async getVehicles(params?: PaginationParams): Promise<Vehicle[]> {
    try {
      const response = await api.get<{ data: Vehicle[] | { items: Vehicle[] } }>(
        '/api/vehicles',
        buildPaginationConfig(params)
      );
      return normalizeCollection(response.data.data);
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca vehiculele.');
    }
  },

  async createVehicle(payload: CreateVehicleRequest): Promise<Vehicle> {
    try {
      const response = await api.post<{ data: Vehicle }>('/api/vehicles', normalizeVehiclePayload(payload));
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut adăuga vehiculul în flotă.');
    }
  },

  async updateVehicle(vehicleId: string, payload: UpdateVehicleRequest): Promise<Vehicle> {
    try {
      const response = await api.put<{ data: Vehicle }>(`/api/vehicles/${vehicleId}`, normalizeVehiclePayload(payload));
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva modificările vehiculului.');
    }
  },

  async generateFleetReportPdf(): Promise<Blob> {
    try {
      const response = await api.get<Blob>('/api/vehicles/report/pdf', {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut genera raportul PDF al flotei.');
    }
  },

  async generateVehicleReportPdf(vehicleId: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`/api/vehicles/${vehicleId}/report/pdf`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut genera raportul PDF al vehiculului selectat.');
    }
  },

  async uploadVehicleDocument(vehicleId: string, payload: FormData): Promise<Vehicle> {
    try {
      const response = await api.post<{ data: Vehicle }>(`/api/vehicles/${vehicleId}/documents`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut adăuga documentul în recordul vehiculului.');
    }
  },

  async downloadVehicleDocument(vehicleId: string, documentId: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(`/api/vehicles/${vehicleId}/documents/${documentId}/file`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut deschide documentul salvat pentru vehicul.');
    }
  },
};

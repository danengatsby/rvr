import type { ExportJobStatus, ReportsOverview } from '@/types/api.types';
import { api } from './api-client';
import { toUserFacingError } from './api-helpers';

export const reportsApi = {
  async getReportsOverview(): Promise<ReportsOverview> {
    try {
      const response = await api.get<{ data: ReportsOverview }>('/api/reports/overview');
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca rapoartele.');
    }
  },

  async requestExport(): Promise<ExportJobStatus> {
    try {
      const response = await api.post<{ data: ExportJobStatus }>('/api/reports/export', {
        format: 'PDF',
      });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut porni exportul.');
    }
  },

  async getExportStatus(jobId: string): Promise<ExportJobStatus> {
    try {
      const response = await api.get<{ data: ExportJobStatus }>(`/api/reports/export/${jobId}`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut verifica statusul exportului.');
    }
  },

  async downloadExport(downloadUrl: string): Promise<Blob> {
    try {
      const response = await api.get<Blob>(downloadUrl, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut descărca exportul generat.');
    }
  },
};

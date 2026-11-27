import type { ReportsExportStatusStorePort } from '@/modules/reports/domain/ports';

export const createGetExportStatusQuery = (statusStore: ReportsExportStatusStorePort) => ({
  execute(jobId: string) {
    return statusStore.get(jobId);
  },
});

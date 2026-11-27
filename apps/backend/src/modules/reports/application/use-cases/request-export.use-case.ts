import { randomUUID } from 'node:crypto';
import type { ReportExportFormat } from '@/types/models.types';
import type { ReportExportPort, ReportsExportStatusStorePort } from '@/modules/reports/domain/ports';

type Dependencies = {
  exportPort: ReportExportPort;
  exportStatusStore: ReportsExportStatusStorePort;
};

export const createRequestExportUseCase = ({ exportPort, exportStatusStore }: Dependencies) => ({
  async execute(format: ReportExportFormat, organizationId: string) {
    const jobId = randomUUID();
    await exportStatusStore.create(jobId);

    try {
      await exportPort.queue(jobId, format, organizationId);
    } catch (error) {
      await exportStatusStore.markFailed(
        jobId,
        error instanceof Error ? error.message : 'Failed to queue report export job'
      );
      throw error;
    }

    return {
      jobId,
      format,
      status: 'PENDING' as const,
    };
  },
});

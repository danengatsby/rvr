import { createQueue } from '@/jobs/queue';
import type { ReportExportPort } from '@/modules/reports/domain/ports';
import type { ReportExportFormat } from '@/types/models.types';
import { pdfService } from '@/services/pdf.service';
import { storageService } from '@/services/storage.service';
import { logger } from '@/utils/logger';

export const reportExportAdapter: ReportExportPort = {
  async queue(jobId: string, format: ReportExportFormat, organizationId: string) {
    const queue = createQueue('reports');
    await queue.add(
      'export-report',
      { jobId, format, organizationId },
      {
        attempts: 3,
        jobId: `report-export:${jobId}`,
        backoff: {
          type: 'exponential',
          delay: 1_000,
        },
      }
    );
  },

  async render(title, payload, fileName, organizationId) {
    try {
      const pdfBuffer = await pdfService.generateReport(title, payload);
      const key = storageService.getReportFileKey(fileName, organizationId);

      await storageService.uploadFile({
        key,
        body: pdfBuffer,
        contentType: 'application/pdf',
      });

      return {
        downloadUrl: storageService.getReportDownloadUrl(fileName),
      };
    } catch (error) {
      logger.warn('Report rendering failed', { error });
      throw error;
    }
  },
};

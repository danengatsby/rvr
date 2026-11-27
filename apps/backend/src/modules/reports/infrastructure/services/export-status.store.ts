import { runInTransaction } from '@/config/database';
import type { ReportsExportStatusStorePort } from '@/modules/reports/domain/ports';
import { outboxRepository } from '@/repositories/outbox.repository';
import { reportExportsRepository } from '@/repositories/report-exports.repository';

const reportExportFormat = 'PDF' as const;

export const exportStatusStore: ReportsExportStatusStorePort = {
  async create(jobId: string) {
    await runInTransaction(async (tx) => {
      await reportExportsRepository.create(jobId, tx);
      await outboxRepository.enqueue(
        {
          type: 'report-export.requested',
          aggregateType: 'report-export',
          aggregateId: jobId,
          occurredAt: new Date().toISOString(),
          payload: {
            exportId: jobId,
            status: 'PENDING',
          },
        },
        tx
      );
    });
  },

  async markProcessing(jobId: string) {
    await runInTransaction(async (tx) => {
      await reportExportsRepository.markProcessing(jobId, tx);
      await outboxRepository.enqueue(
        {
          type: 'report-export.processing',
          aggregateType: 'report-export',
          aggregateId: jobId,
          occurredAt: new Date().toISOString(),
          payload: {
            exportId: jobId,
            status: 'PROCESSING',
          },
        },
        tx
      );
    });
  },

  async markCompleted(jobId: string, downloadUrl: string) {
    await runInTransaction(async (tx) => {
      await reportExportsRepository.markCompleted(jobId, downloadUrl, tx);
      await outboxRepository.enqueue(
        {
          type: 'report-export.completed',
          aggregateType: 'report-export',
          aggregateId: jobId,
          occurredAt: new Date().toISOString(),
          payload: {
            exportId: jobId,
            status: 'COMPLETED',
            downloadUrl,
          },
        },
        tx
      );
    });
  },

  async markFailed(jobId: string, errorMessage: string) {
    await runInTransaction(async (tx) => {
      await reportExportsRepository.markFailed(jobId, tx);
      await outboxRepository.enqueue(
        {
          type: 'report-export.failed',
          aggregateType: 'report-export',
          aggregateId: jobId,
          occurredAt: new Date().toISOString(),
          payload: {
            exportId: jobId,
            status: 'FAILED',
            errorMessage,
          },
        },
        tx
      );
    });
  },

  async get(jobId: string) {
    const exportRecord = await reportExportsRepository.findById(jobId);

    return (
      (exportRecord
        ? {
            jobId: exportRecord.id,
            format: reportExportFormat,
            status: exportRecord.status,
            downloadUrl: exportRecord.downloadUrl,
          }
        : null) ?? {
        jobId,
        format: reportExportFormat,
        status: 'PENDING',
      }
    );
  },
};

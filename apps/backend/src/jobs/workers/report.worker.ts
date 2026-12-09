import { createQueue } from '@/jobs/queue';
import { prismaBaseClient } from '@/prisma/client';
import { runWithTenantContext } from '@/middleware/tenant.middleware';
import { reportsQueryRepositoryAdapter } from '@/modules/reports/infrastructure/repositories/reports.repository.adapter';
import { exportStatusStore } from '@/modules/reports/infrastructure/services/export-status.store';
import { reportExportAdapter } from '@/modules/reports/infrastructure/services/report-export.adapter';
import type { ReportExportFormat } from '@/types/models.types';
import { logger } from '@/utils/logger';

type ReportExportJobData = {
  jobId: string;
  format: ReportExportFormat;
  organizationId: string;
};

export type ReportWorkerHandle = {
  stop: () => Promise<void>;
};

const buildExportPayload = async () => {
  const [revenueByZone, fleetUtilization, driverPerformance] = await Promise.all([
    reportsQueryRepositoryAdapter.getRevenueByZone(),
    reportsQueryRepositoryAdapter.getFleetUtilization(),
    reportsQueryRepositoryAdapter.getDriverPerformance(),
  ]);

  return {
    revenueByZone,
    fleetUtilization,
    driverPerformance,
  };
};

const processReportExportJob = async (jobId: string, format: ReportExportFormat, organizationId: string) => {
  const organization = await prismaBaseClient.organization.findUnique({
    where: { id: organizationId, isActive: true },
    select: { id: true, plan: true, slug: true, timezone: true },
  });
  if (!organization) {
    throw new Error('Report export organization is unavailable.');
  }

  return runWithTenantContext(
    { organizationId: organization.id, plan: organization.plan, slug: organization.slug, timezone: organization.timezone },
    async () => {
      await exportStatusStore.markProcessing(jobId);

      if (format !== 'PDF') {
        throw new Error(`Unsupported report export format: ${format}`);
      }

      const payload = await buildExportPayload();
      const { downloadUrl } = await reportExportAdapter.render(
        'Revenue export',
        payload,
        `${jobId}.pdf`,
        organization.id
      );

      await exportStatusStore.markCompleted(jobId, downloadUrl);
    }
  );
};

const markExportFailedAfterRetries = async (job: {
  data: ReportExportJobData;
  attemptsMade: number;
  opts: { attempts?: number };
}, error: Error) => {
  if (job.attemptsMade < (job.opts.attempts ?? 1)) {
    return;
  }

  const organization = await prismaBaseClient.organization.findUnique({
    where: { id: job.data.organizationId, isActive: true },
    select: { id: true, plan: true, slug: true, timezone: true },
  });
  if (!organization) {
    throw new Error('Report export organization is unavailable.');
  }

  await runWithTenantContext(
    { organizationId: organization.id, plan: organization.plan, slug: organization.slug, timezone: organization.timezone },
    () => exportStatusStore.markFailed(job.data.jobId, error.message)
  );
};

export const startReportWorker = (): ReportWorkerHandle => {
  const queue = createQueue('reports');

  void queue.process('export-report', async (job) => {
    const { jobId, format, organizationId } = job.data as ReportExportJobData;
    await processReportExportJob(jobId, format, organizationId);
  });

  queue.on('failed', (job, error) => {
    logger.error('Report worker job failed', {
      jobId: job?.data?.jobId,
      error,
    });
    if (job) {
      void markExportFailedAfterRetries(
        job as unknown as Parameters<typeof markExportFailedAfterRetries>[0],
        error
      ).catch((markError) => {
        logger.error('Failed to persist final report export failure', {
          jobId: job.data?.jobId,
          error: markError,
        });
      });
    }
  });

  logger.info('Report worker started');

  return {
    async stop() {
      await queue.close();
      logger.info('Report worker stopped');
    },
  };
};

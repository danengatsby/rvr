import type { NextFunction, Request, Response } from 'express';
import { reportExportRequestSchema } from '@taxi/shared';
import { createGetDashboardSummaryQuery } from '@/modules/reports/application/queries/get-dashboard-summary.query';
import { createGetDriversReportQuery } from '@/modules/reports/application/queries/get-drivers-report.query';
import { createGetExportStatusQuery } from '@/modules/reports/application/queries/get-export-status.query';
import { createGetFleetReportQuery } from '@/modules/reports/application/queries/get-fleet-report.query';
import { createGetOverviewQuery } from '@/modules/reports/application/queries/get-overview.query';
import { createGetRevenueReportQuery } from '@/modules/reports/application/queries/get-revenue-report.query';
import { createRequestExportUseCase } from '@/modules/reports/application/use-cases/request-export.use-case';
import { dashboardReadRepositoryAdapter } from '@/modules/reports/infrastructure/repositories/dashboard-read.repository.adapter';
import { reportsQueryRepositoryAdapter } from '@/modules/reports/infrastructure/repositories/reports.repository.adapter';
import { createDashboardAssembler } from '@/modules/reports/infrastructure/services/dashboard-assembler.adapter';
import { exportStatusStore } from '@/modules/reports/infrastructure/services/export-status.store';
import { reportExportAdapter } from '@/modules/reports/infrastructure/services/report-export.adapter';
import { reportExportsRepository } from '@/repositories/report-exports.repository';
import { storageService } from '@/services/storage.service';

const dashboardAssembler = createDashboardAssembler({
  reportsRepository: reportsQueryRepositoryAdapter,
  dashboardReadRepository: dashboardReadRepositoryAdapter,
});

const getDashboardSummaryQuery = createGetDashboardSummaryQuery(dashboardAssembler);
const getRevenueReportQuery = createGetRevenueReportQuery(reportsQueryRepositoryAdapter);
const getDriversReportQuery = createGetDriversReportQuery(reportsQueryRepositoryAdapter);
const getFleetReportQuery = createGetFleetReportQuery(reportsQueryRepositoryAdapter);
const getOverviewQuery = createGetOverviewQuery(reportsQueryRepositoryAdapter);
const requestExportUseCase = createRequestExportUseCase({
  exportPort: reportExportAdapter,
  exportStatusStore,
});
const getExportStatusQuery = createGetExportStatusQuery(exportStatusStore);

export const reportsController = {
  async dashboard(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getDashboardSummaryQuery.execute() });
    } catch (error) {
      next(error);
    }
  },

  async revenue(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getRevenueReportQuery.execute() });
    } catch (error) {
      next(error);
    }
  },

  async drivers(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getDriversReportQuery.execute() });
    } catch (error) {
      next(error);
    }
  },

  async fleet(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getFleetReportQuery.execute() });
    } catch (error) {
      next(error);
    }
  },

  async overview(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getOverviewQuery.execute() });
    } catch (error) {
      next(error);
    }
  },

  async export(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = reportExportRequestSchema.parse(request.body);
      const organizationId = request.tenant?.organizationId;
      if (!organizationId) {
        throw new Error('Tenant context is required to export reports.');
      }
      response
        .status(202)
        .json({ data: await requestExportUseCase.execute(payload.format, organizationId) });
    } catch (error) {
      next(error);
    }
  },

  async exportStatus(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getExportStatusQuery.execute(request.params.jobId) });
    } catch (error) {
      next(error);
    }
  },

  async downloadExport(request: Request, response: Response, next: NextFunction) {
    try {
      const { fileName } = request.params;

      if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
        response.status(400).json({ message: 'Invalid export file name' });
        return;
      }

      const organizationId = request.tenant?.organizationId;
      const exportId = fileName.endsWith('.pdf') ? fileName.slice(0, -4) : '';
      if (!organizationId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(exportId)) {
        response.status(404).json({ message: 'Export file not found' });
        return;
      }

      const exportRecord = await reportExportsRepository.findById(exportId);
      if (!exportRecord || exportRecord.status !== 'COMPLETED') {
        response.status(404).json({ message: 'Export file not found' });
        return;
      }

      let file: Awaited<ReturnType<typeof storageService.downloadFile>>;
      try {
        file = await storageService.downloadFile(storageService.getReportFileKey(fileName, organizationId));
      } catch (error) {
        // Keep exports created before organization-scoped storage keys readable after deployment.
        if (!(error instanceof Error) || error.message !== 'Stored file not found') {
          throw error;
        }
        file = await storageService.downloadFile(storageService.getReportFileKey(fileName));
      }

      response.setHeader('Content-Type', file.contentType);
      response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      response.send(file.body);
    } catch (error) {
      if (error instanceof Error && error.message === 'Stored file not found') {
        response.status(404).json({ message: 'Export file not found' });
        return;
      }

      next(error);
    }
  },
};

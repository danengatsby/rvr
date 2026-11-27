import type { DatabaseClient } from '@/config/database';
import { prisma } from '@/config/database';

export type ReportExportRecord = {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  downloadUrl?: string;
  createdAt: string;
  updatedAt: string;
};

const mapReportExportRecord = (
  exportRecord: {
    id: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    downloadUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
  }
): ReportExportRecord => ({
  id: exportRecord.id,
  status: exportRecord.status,
  downloadUrl: exportRecord.downloadUrl ?? undefined,
  createdAt: exportRecord.createdAt.toISOString(),
  updatedAt: exportRecord.updatedAt.toISOString(),
});

export const reportExportsRepository = {
  async create(id: string, db: DatabaseClient = prisma) {
    const createdExport = await db.reportExport.create({
      data: {
        id,
        status: 'PENDING',
      },
    });

    return mapReportExportRecord(createdExport);
  },

  async findById(id: string, db: DatabaseClient = prisma) {
    const exportRecord = await db.reportExport.findUnique({
      where: { id },
    });

    return exportRecord ? mapReportExportRecord(exportRecord) : null;
  },

  async markProcessing(id: string, db: DatabaseClient = prisma) {
    const exportRecord = await db.reportExport.update({
      where: { id },
      data: {
        status: 'PROCESSING',
      },
    });

    return mapReportExportRecord(exportRecord);
  },

  async markCompleted(id: string, downloadUrl: string, db: DatabaseClient = prisma) {
    const exportRecord = await db.reportExport.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        downloadUrl,
      },
    });

    return mapReportExportRecord(exportRecord);
  },

  async markFailed(id: string, db: DatabaseClient = prisma) {
    const exportRecord = await db.reportExport.update({
      where: { id },
      data: {
        status: 'FAILED',
      },
    });

    return mapReportExportRecord(exportRecord);
  },
};

import type { DatabaseClient } from '@/config/database';
import { getTenantContext } from '@/middleware/tenant.middleware';
import { reportExportAdapter } from '@/modules/reports/infrastructure/services/report-export.adapter';
import { notificationsService } from '@/services/notifications.service';
import type {
  ReportExportCompletedEvent,
  ReportExportFailedEvent,
  ReportExportRequestedEvent,
} from '@/shared/outbox/domain-events';

const getShortId = (value: string) => value.slice(0, 8).toUpperCase();

export const handleReportExportRequestedOutboxEvent = async (event: ReportExportRequestedEvent) => {
  const organizationId = getTenantContext()?.organizationId;
  if (!organizationId) {
    throw new Error('Report export event is missing its tenant context.');
  }

  await reportExportAdapter.queue(event.payload.exportId, 'PDF', organizationId);
};

export const handleReportExportCompletedOutboxEvent = async (
  event: ReportExportCompletedEvent,
  db: DatabaseClient
) => {
  const notifications = await notificationsService.createForOperationalUsers(
    {
      type: event.type,
      title: `Export PDF gata: ${getShortId(event.payload.exportId)}`,
      body: `Exportul ${getShortId(event.payload.exportId)} a fost generat și poate fi descărcat.`,
      data: {
        exportId: event.payload.exportId,
        downloadUrl: event.payload.downloadUrl,
        status: event.payload.status,
      },
    },
    db
  );

  return [() => notificationsService.emitCreatedNotifications(notifications)];
};

export const handleReportExportFailedOutboxEvent = async (
  event: ReportExportFailedEvent,
  db: DatabaseClient
) => {
  const notifications = await notificationsService.createForOperationalUsers(
    {
      type: event.type,
      title: `Export PDF eșuat: ${getShortId(event.payload.exportId)}`,
      body: `Exportul ${getShortId(event.payload.exportId)} a eșuat și cere verificare operațională.`,
      data: {
        exportId: event.payload.exportId,
        errorMessage: event.payload.errorMessage,
        status: event.payload.status,
      },
    },
    db
  );

  return [() => notificationsService.emitCreatedNotifications(notifications)];
};

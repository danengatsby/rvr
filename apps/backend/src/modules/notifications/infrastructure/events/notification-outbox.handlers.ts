import { enqueueEmailJob } from '@/jobs/workers/email.worker';
import { enqueueSmsJob } from '@/jobs/workers/sms.worker';
import type { NotificationEmailRequestedEvent, NotificationSmsRequestedEvent } from '@/shared/outbox/domain-events';
import type { DatabaseClient } from '@/config/database';
import type { EmailTemplateId } from '@/modules/notifications/templates/email.templates';
import type { SmsTemplateId } from '@/modules/notifications/templates/sms.templates';

export const handleNotificationEmailRequestedOutboxEvent = async (
  event: NotificationEmailRequestedEvent,
  _db: DatabaseClient
) => {
  await enqueueEmailJob({
    requestId: event.payload.requestId,
    to: event.payload.to,
    template: event.payload.template as EmailTemplateId,
    vars: event.payload.vars,
  });
};

export const handleNotificationSmsRequestedOutboxEvent = async (
  event: NotificationSmsRequestedEvent,
  _db: DatabaseClient
) => {
  await enqueueSmsJob({
    requestId: event.payload.requestId,
    to: event.payload.to,
    template: event.payload.template as SmsTemplateId,
    vars: event.payload.vars,
  });
};

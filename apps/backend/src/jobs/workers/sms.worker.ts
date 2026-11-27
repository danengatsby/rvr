import { createQueue } from '@/jobs/queue';
import { notificationsService } from '@/services/notifications.service';
import type { SmsTemplateId } from '@/modules/notifications/templates/sms.templates';
import { logger } from '@/utils/logger';

export const SMS_QUEUE_NAME = 'notifications:sms';
const SMS_JOB_NAME = 'deliver-sms';

export type SmsJobData = {
  requestId: string;
  to: string;
  template: SmsTemplateId;
  vars?: Record<string, unknown>;
};

export type SmsWorkerHandle = {
  stop: () => Promise<void>;
};

export const enqueueSmsJob = async (payload: SmsJobData) => {
  const queue = createQueue(SMS_QUEUE_NAME);

  await queue.add(SMS_JOB_NAME, payload, {
    jobId: payload.requestId,
    attempts: 5,
    backoff: {
      type: 'exponential',
      delay: 1_000,
    },
  });
};

const processSmsJob = async (payload: SmsJobData) => {
  await notificationsService.deliverSms(payload);
};

export const startSmsWorker = (): SmsWorkerHandle => {
  const queue = createQueue(SMS_QUEUE_NAME);

  void queue.process(SMS_JOB_NAME, async (job) => {
    await processSmsJob(job.data as SmsJobData);
  });

  queue.on('failed', (job, error) => {
    logger.error('SMS worker job failed', {
      requestId: job?.data?.requestId,
      error,
    });
  });

  logger.info('SMS worker started');

  return {
    async stop() {
      await queue.close();
      logger.info('SMS worker stopped');
    },
  };
};

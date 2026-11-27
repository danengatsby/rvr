import { createQueue } from '@/jobs/queue';
import { emailService, type EmailPayload } from '@/services/email.service';
import type { EmailTemplateId } from '@/modules/notifications/templates/email.templates';
import { logger } from '@/utils/logger';

export const EMAIL_QUEUE_NAME = 'notifications:email';
const EMAIL_JOB_NAME = 'deliver-email';

export type EmailJobData = {
  requestId: string;
  to: string;
  template: EmailTemplateId;
  vars?: Record<string, unknown>;
};

export type EmailWorkerHandle = {
  stop: () => Promise<void>;
};

export const enqueueEmailJob = async (payload: EmailJobData) => {
  const queue = createQueue(EMAIL_QUEUE_NAME);

  await queue.add(EMAIL_JOB_NAME, payload, {
    jobId: payload.requestId,
    attempts: 5,
    backoff: {
      type: 'exponential',
      delay: 1_000,
    },
  });
};

const processEmailJob = async (payload: EmailJobData) => {
  await emailService.deliver(payload satisfies EmailPayload);
};

export const startEmailWorker = (): EmailWorkerHandle => {
  const queue = createQueue(EMAIL_QUEUE_NAME);

  void queue.process(EMAIL_JOB_NAME, async (job) => {
    await processEmailJob(job.data as EmailJobData);
  });

  queue.on('failed', (job, error) => {
    logger.error('Email worker job failed', {
      requestId: job?.data?.requestId,
      error,
    });
  });

  logger.info('Email worker started');

  return {
    async stop() {
      await queue.close();
      logger.info('Email worker stopped');
    },
  };
};

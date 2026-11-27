import { env } from '@/config/env';
import { outboxRelay } from '@/shared/outbox/outbox.relay';
import { logger } from '@/utils/logger';

type OutboxWorkerOptions = {
  batchSize?: number;
  pollIntervalMs?: number;
};

export type OutboxWorkerHandle = {
  flushNow: () => Promise<void>;
  stop: () => Promise<void>;
};

export const startOutboxWorker = (options: OutboxWorkerOptions = {}): OutboxWorkerHandle => {
  const batchSize = options.batchSize ?? env.OUTBOX_BATCH_SIZE;
  const pollIntervalMs = options.pollIntervalMs ?? env.OUTBOX_POLL_INTERVAL_MS;
  let isStopped = false;
  let timer: NodeJS.Timeout | null = null;
  let activeRun: Promise<void> | null = null;

  const scheduleNextRun = () => {
    if (isStopped) {
      return;
    }

    timer = setTimeout(() => {
      void runCycle();
    }, pollIntervalMs);
  };

  const flushAvailable = async () => {
    let processedEvents = 0;
    while (!isStopped && processedEvents < batchSize) {
      const processed = await outboxRelay.flushPending(1);
      if (processed === 0) {
        return;
      }
      processedEvents += processed;
    }
  };

  const runCycle = () => {
    if (isStopped) {
      return Promise.resolve();
    }

    if (activeRun) {
      return activeRun;
    }

    activeRun = (async () => {
      try {
        await flushAvailable();
      } catch (error) {
        logger.error('Outbox worker cycle failed', { error });
      } finally {
        activeRun = null;

        if (!isStopped) {
          scheduleNextRun();
        }
      }
    })();

    return activeRun;
  };

  logger.info('Outbox worker started', { batchSize, pollIntervalMs });
  void runCycle();

  return {
    async flushNow() {
      await runCycle();
    },
    async stop() {
      if (isStopped) {
        return;
      }

      isStopped = true;

      if (timer) {
        clearTimeout(timer);
        timer = null;
      }

      await activeRun;
      logger.info('Outbox worker stopped');
    },
  };
};

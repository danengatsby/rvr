import { prisma } from '@/config/database';
import { startOutboxWorker } from '@/jobs/workers/outbox.worker';
import { logger } from '@/utils/logger';

const outboxWorker = startOutboxWorker();

let isShuttingDown = false;

const gracefulShutdown = async (signal: NodeJS.Signals) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, stopping outbox worker`);

  await outboxWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

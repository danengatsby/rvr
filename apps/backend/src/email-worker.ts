import { prisma } from '@/config/database';
import { startEmailWorker } from '@/jobs/workers/email.worker';
import { logger } from '@/utils/logger';

const emailWorker = startEmailWorker();

let isShuttingDown = false;

const gracefulShutdown = async (signal: NodeJS.Signals) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, stopping email worker`);

  await emailWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

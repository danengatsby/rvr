import { prisma } from '@/config/database';
import { startSmsWorker } from '@/jobs/workers/sms.worker';
import { logger } from '@/utils/logger';

const smsWorker = startSmsWorker();

let isShuttingDown = false;

const gracefulShutdown = async (signal: NodeJS.Signals) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, stopping sms worker`);

  await smsWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

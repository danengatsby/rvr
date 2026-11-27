import { prisma } from '@/config/database';
import { startReportWorker } from '@/jobs/workers/report.worker';
import { logger } from '@/utils/logger';

const reportWorker = startReportWorker();

let isShuttingDown = false;

const gracefulShutdown = async (signal: NodeJS.Signals) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, stopping report worker`);

  await reportWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

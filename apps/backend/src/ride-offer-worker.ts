import { prisma } from '@/config/database';
import { startRideOfferWorker } from '@/jobs/workers/ride-offer.worker';
import { logger } from '@/utils/logger';

const rideOfferWorker = startRideOfferWorker();

let isShuttingDown = false;

const gracefulShutdown = async (signal: NodeJS.Signals) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, stopping ride offer worker`);

  await rideOfferWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

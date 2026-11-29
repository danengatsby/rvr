import { createServer } from 'node:http';
import type { ScheduledTask } from 'node-cron';
import { env } from '@/config/env';
import { prisma } from '@/config/database';
import { getRedis } from '@/config/redis';
import { scheduleStatsCron } from '@/cron/stats.cron';
import { createApp } from '@/config/app';
import { captureException, flushSentry, initializeSentry } from '@/monitoring/sentry';
import { geoConfigService } from '@/services/geo-config.service';
import { logger } from '@/utils/logger';
import { createSocketServer } from '@/websocket/socket';

initializeSentry('backend-api');

const app = createApp();
const httpServer = createServer(app);
const io = createSocketServer(httpServer);
const scheduledTasks: ScheduledTask[] = [];
scheduledTasks.push(scheduleStatsCron());
void geoConfigService.warmDefaultMapConfig();

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info(`Server running on ${env.HOST}:${env.PORT}`);
});

httpServer.on('error', (error: NodeJS.ErrnoException) => {
  captureException(error, {
    extra: {
      source: 'http-server',
    },
  });

  if (error.code === 'EADDRINUSE') {
    logger.error(`Port ${env.PORT} is already in use`);
    process.exit(1);
  }

  logger.error('Unhandled HTTP server error', { error });
  process.exit(1);
});

let isShuttingDown = false;

const gracefulShutdown = async (signal: NodeJS.Signals, exitCode = 0) => {
  if (isShuttingDown) {
    return;
  }


  isShuttingDown = true;
  logger.info(`Received ${signal}, starting graceful shutdown`);

  for (const task of scheduledTasks) {
    task.stop();
  }

  await new Promise<void>((resolve) => {
    io.close(() => resolve());
  });

  try {
    const redis = getRedis();

    if (redis.status !== 'end') {
      await redis.quit();
    }
  } catch (error) {
    logger.error('Failed to close Redis cleanly', {
      message: error instanceof Error ? error.message : String(error),
      code: error instanceof Error ? error.name : 'UNKNOWN',
    });
  }

  await prisma.$disconnect();
  await flushSentry();
  process.exit(exitCode);
};

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason });
  captureException(reason, {
    extra: {
      source: 'unhandledRejection',
    },
  });
  void gracefulShutdown('SIGTERM', 1);
});

process.on('uncaughtExceptionMonitor', (error, origin) => {
  logger.error('Uncaught exception', { error, origin });
  captureException(error, {
    extra: {
      origin,
      source: 'uncaughtExceptionMonitor',
    },
  });
});

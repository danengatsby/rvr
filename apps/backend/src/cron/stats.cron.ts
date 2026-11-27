import cron from 'node-cron';
import { logger } from '@/utils/logger';

export const scheduleStatsCron = () =>
  cron.schedule('15 0 * * *', () => {
    logger.info('stats.cron executed');
  });

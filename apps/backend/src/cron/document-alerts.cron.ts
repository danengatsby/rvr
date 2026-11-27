import cron from 'node-cron';
import { logger } from '@/utils/logger';

export const scheduleDocumentAlertsCron = () =>
  cron.schedule('0 0 * * *', () => {
    logger.info('document-alerts.cron executed');
  });

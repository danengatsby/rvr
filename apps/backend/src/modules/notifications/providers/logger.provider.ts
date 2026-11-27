import type { EmailProvider, SmsProvider } from '@/modules/notifications/providers/notification.provider';
import { logger } from '@/utils/logger';

export class LoggerEmailProvider implements EmailProvider {
  async send(payload: { to: string; subject: string; html: string; text: string }) {
    logger.info('Email delivered via logger fallback', {
      to: payload.to,
      subject: payload.subject,
    });
  }
}

export class LoggerSmsProvider implements SmsProvider {
  async send(payload: { to: string; body: string }) {
    logger.info('SMS delivered via logger fallback', {
      to: payload.to,
    });
  }
}

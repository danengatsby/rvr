import { randomUUID } from 'node:crypto';
import { prisma, type DatabaseClient } from '@/config/database';
import { outboxRepository } from '@/repositories/outbox.repository';
import type { EmailTemplateId } from '@/modules/notifications/templates/email.templates';
import { renderEmailTemplate } from '@/modules/notifications/templates/email.templates';
import { getEmailProvider, resolveEmailProviderName } from '@/modules/notifications/providers';
import { logger } from '@/utils/logger';
import { 
  validateEmailVars, 
  tryValidateEmailVars,
  type AllEmailVariables 
} from '@/modules/notifications/validators/notification-variables.schemas';
import { 
  getErrorMessage, 
  isDomainError, 
  buildErrorContext 
} from '@/utils/error.utils';

export type EmailPayload = {
  to: string;
  template: EmailTemplateId;
  vars?: Record<string, unknown>;
};

export const emailService = {
  async send(payload: EmailPayload, db: DatabaseClient = prisma) {
    const requestId = randomUUID();
    
    // Validate email variables early to catch issues before queueing
    const variationResult = tryValidateEmailVars(payload.template, payload.vars);
    if (!variationResult.ok) {
      logger.warn('Invalid email variables', {
        template: payload.template,
        errors: variationResult.errors,
      });
    }

    await outboxRepository.enqueue(
      {
        type: 'notification.email-requested',
        aggregateType: 'notification',
        aggregateId: requestId,
        occurredAt: new Date().toISOString(),
        payload: {
          requestId,
          to: payload.to,
          template: payload.template,
          vars: payload.vars,
        },
      },
      db
    );

    return {
      requestId,
    };
  },

  async deliver(payload: EmailPayload) {
    try {
      // Validate variables before rendering
      const validVars = tryValidateEmailVars(payload.template, payload.vars);
      
      const emailProvider = getEmailProvider();
      const renderedTemplate = renderEmailTemplate(
        payload.template, 
        validVars.ok ? validVars.data : payload.vars
      );

      await emailProvider.send({
        to: payload.to,
        subject: renderedTemplate.subject,
        html: renderedTemplate.html,
        text: renderedTemplate.text,
      });

      logger.info('Email delivered', {
        provider: resolveEmailProviderName(),
        to: payload.to,
        template: payload.template,
        subject: renderedTemplate.subject,
      });
    } catch (error) {
      const errorContext = buildErrorContext(error, {
        template: payload.template,
        to: payload.to,
      });
      logger.error('Failed to deliver email', errorContext);
      throw error;
    }
  },
};

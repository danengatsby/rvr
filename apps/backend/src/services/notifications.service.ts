import { randomUUID } from 'node:crypto';
import { prisma, type DatabaseClient } from '@/config/database';
import { outboxRepository } from '@/repositories/outbox.repository';
import { notificationsRepository } from '@/repositories/notifications.repository';
import { usersRepository } from '@/repositories/users.repository';
import { emailService } from '@/services/email.service';
import type { NotificationRecord } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { notificationGateway } from '@/websocket/notification.gateway';
import { webPushService } from '@/services/web-push.service';
import { getSmsProvider, resolveSmsProviderName } from '@/modules/notifications/providers';
import { renderSmsTemplate, type SmsTemplateId } from '@/modules/notifications/templates/sms.templates';

type OperationalNotificationInput = {
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

type UserNotificationInput = OperationalNotificationInput & {
  userId: string;
};

type SmsPayload = {
  to: string;
  template: SmsTemplateId;
  vars?: Record<string, unknown>;
};

export const notificationsService = {
  async sendEmail(recipient: string, subject: string, body = subject, db: DatabaseClient = prisma) {
    return emailService.send(
      {
        to: recipient,
        template: 'operational-message',
        vars: {
          subject,
          body,
        },
      },
      db
    );
  },

  async requestSms(payload: SmsPayload, db: DatabaseClient = prisma) {
    const requestId = randomUUID();

    await outboxRepository.enqueue(
      {
        type: 'notification.sms-requested',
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

  async sendSms(phoneNumber: string, message: string, db: DatabaseClient = prisma) {
    return this.requestSms(
      {
        to: phoneNumber,
        template: 'generic-message',
        vars: {
          message,
        },
      },
      db
    );
  },

  async deliverSms(payload: SmsPayload) {
    const smsProvider = getSmsProvider();
    const body = renderSmsTemplate(payload.template, payload.vars);

    await smsProvider.send({
      to: payload.to,
      body,
    });

    logger.info('SMS delivered', {
      provider: resolveSmsProviderName(),
      to: payload.to,
      template: payload.template,
    });
  },

  async listForUser(userId: string, limit = 10) {
    return notificationsRepository.findManyForUser(userId, limit);
  },

  async markAllReadForUser(userId: string) {
    return notificationsRepository.markAllReadForUser(userId);
  },

  async createForOperationalUsers(
    input: OperationalNotificationInput,
    db: DatabaseClient
  ): Promise<NotificationRecord[]> {
    const users = await usersRepository.findOperationalUsers(db);

    if (users.length === 0) {
      return [];
    }

    return notificationsRepository.createMany(
      users.map((user) => ({
        userId: user.id,
        type: input.type,
        title: input.title,
        body: input.body,
        data: input.data,
      })),
      db
    );
  },

  async createForUser(input: UserNotificationInput, db: DatabaseClient): Promise<NotificationRecord[]> {
    return notificationsRepository.createMany(
      [
        {
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: input.data,
        },
      ],
      db
    );
  },

  async emitCreatedNotifications(notifications: NotificationRecord[]) {
    await Promise.all(
      notifications.map(async (notification) => {
        notificationGateway.emitCreated(notification);
        await webPushService.sendNotification(notification);
      })
    );
  },
};

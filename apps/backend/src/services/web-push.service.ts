import webpush from 'web-push';
import { env } from '@/config/env';
import { clientPushSubscriptionsRepository } from '@/repositories/client-push-subscriptions.repository';
import { pushSubscriptionsRepository } from '@/repositories/push-subscriptions.repository';
import { ConflictError } from '@/shared/domain/domain.error';
import type { NotificationRecord } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { getErrorMessage } from '@/utils/error.utils';

type WebPushPayload = {
  title: string;
  body: string;
  tag: string;
  data: Record<string, unknown>;
};

/**
 * Web push error discriminator
 */
interface WebPushError {
  statusCode?: number;
  [key: string]: unknown;
}

/**
 * Type-safe web push error checker
 */
const isWebPushError = (error: unknown): error is WebPushError => {
  return typeof error === 'object' && error !== null;
};

/**
 * Check if subscription is expired (status 404 or 410)
 */
const isExpiredSubscription = (error: unknown): boolean => {
  if (!isWebPushError(error)) {
    return false;
  }
  const statusCode = error.statusCode as number | undefined;
  return statusCode === 404 || statusCode === 410;
};

const pushNotificationsConfigured = Boolean(
  env.WEB_PUSH_SUBJECT && env.WEB_PUSH_VAPID_PUBLIC_KEY && env.WEB_PUSH_VAPID_PRIVATE_KEY
);

if (pushNotificationsConfigured) {
  webpush.setVapidDetails(env.WEB_PUSH_SUBJECT!, env.WEB_PUSH_VAPID_PUBLIC_KEY!, env.WEB_PUSH_VAPID_PRIVATE_KEY!);
}

const buildNotificationUrl = (notification: NotificationRecord) => {
  if (typeof notification.data?.rideId === 'string') {
    return `/?rideId=${encodeURIComponent(notification.data.rideId)}`;
  }

  return '/';
};

const buildPayload = (notification: NotificationRecord): WebPushPayload => ({
  title: notification.title,
  body: notification.body,
  tag: `notification:${notification.id}`,
  data: {
    ...notification.data,
    notificationId: notification.id,
    type: notification.type,
    url: buildNotificationUrl(notification),
  },
});

type DeliverableSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: string | null;
};

/** Sends one payload to every subscription and returns the endpoints the push service says are gone. */
const deliver = async (
  subscriptions: DeliverableSubscription[],
  message: WebPushPayload,
  logContext: Record<string, unknown>
) => {
  const payload = JSON.stringify(message);
  const expiredEndpoints: string[] = [];

  await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            expirationTime: subscription.expirationTime ? new Date(subscription.expirationTime).getTime() : null,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          },
          payload,
          {
            TTL: 60,
            urgency: 'high',
          }
        );
      } catch (error) {
        if (isExpiredSubscription(error)) {
          expiredEndpoints.push(subscription.endpoint);
          return;
        }

        logger.warn('Web push delivery failed', {
          ...logContext,
          endpoint: subscription.endpoint,
          errorMessage: getErrorMessage(error),
          errorType: error instanceof Error ? error.name : typeof error,
        });
      }
    })
  );

  return expiredEndpoints;
};

export type ClientPushMessage = {
  title: string;
  body: string;
  /** Same tag replaces the previous notification instead of stacking (e.g. one per ride). */
  tag: string;
  data?: Record<string, unknown>;
};

export const webPushService = {
  isConfigured() {
    return pushNotificationsConfigured;
  },

  getPublicConfig() {
    return {
      enabled: pushNotificationsConfigured,
      publicKey: pushNotificationsConfigured ? env.WEB_PUSH_VAPID_PUBLIC_KEY : undefined,
    };
  },

  assertConfigured() {
    if (!pushNotificationsConfigured) {
      throw new ConflictError(
        'Push notifications nu sunt configurate pe server. Setează cheile VAPID înainte de activare.',
        'PUSH_NOT_CONFIGURED'
      );
    }
  },

  async saveSubscription(
    userId: string,
    payload: {
      endpoint: string;
      expirationTime?: Date | null;
      keys: {
        p256dh: string;
        auth: string;
      };
      userAgent?: string;
    }
  ) {
    this.assertConfigured();

    return pushSubscriptionsRepository.upsertForUser(userId, {
      endpoint: payload.endpoint,
      expirationTime: payload.expirationTime ?? null,
      p256dh: payload.keys.p256dh,
      auth: payload.keys.auth,
      userAgent: payload.userAgent,
    });
  },

  async deleteSubscription(userId: string, endpoint: string) {
    return pushSubscriptionsRepository.deleteForUser(userId, endpoint);
  },

  async sendNotification(notification: NotificationRecord) {
    if (!pushNotificationsConfigured) {
      return;
    }

    const subscriptions = await pushSubscriptionsRepository.findManyByUserId(notification.userId);

    if (subscriptions.length === 0) {
      return;
    }

    const expiredEndpoints = await deliver(subscriptions, buildPayload(notification), {
      userId: notification.userId,
      notificationId: notification.id,
    });

    if (expiredEndpoints.length > 0) {
      await pushSubscriptionsRepository.deleteByEndpoints(expiredEndpoints);
    }
  },

  async saveClientSubscription(
    clientId: string,
    organizationId: string,
    payload: {
      endpoint: string;
      expirationTime?: Date | null;
      keys: { p256dh: string; auth: string };
      userAgent?: string;
    }
  ) {
    this.assertConfigured();

    return clientPushSubscriptionsRepository.upsertForClient(clientId, organizationId, {
      endpoint: payload.endpoint,
      expirationTime: payload.expirationTime ?? null,
      p256dh: payload.keys.p256dh,
      auth: payload.keys.auth,
      userAgent: payload.userAgent,
    });
  },

  async deleteClientSubscription(clientId: string, endpoint: string) {
    return clientPushSubscriptionsRepository.deleteForClient(clientId, endpoint);
  },

  async sendToClient(clientId: string, message: ClientPushMessage) {
    if (!pushNotificationsConfigured) {
      return;
    }

    const subscriptions = await clientPushSubscriptionsRepository.findManyByClientId(clientId);

    if (subscriptions.length === 0) {
      return;
    }

    const expiredEndpoints = await deliver(
      subscriptions,
      { title: message.title, body: message.body, tag: message.tag, data: { url: '/', ...message.data } },
      { clientId, tag: message.tag }
    );

    if (expiredEndpoints.length > 0) {
      await clientPushSubscriptionsRepository.deleteByEndpoints(expiredEndpoints);
    }
  },
};

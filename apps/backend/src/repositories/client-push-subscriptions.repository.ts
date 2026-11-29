import { prisma, type DatabaseClient } from '@/config/database';
import { prismaBaseClient } from '@/prisma/client';

export type StoredClientPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: string | null;
};

type SaveClientPushSubscriptionPayload = {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime?: Date | null;
  userAgent?: string;
};

const selectFields = {
  endpoint: true,
  p256dh: true,
  auth: true,
  expirationTime: true,
} as const;

const mapSubscription = (subscription: {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: Date | null;
}): StoredClientPushSubscription => ({
  ...subscription,
  expirationTime: subscription.expirationTime?.toISOString() ?? null,
});

export const clientPushSubscriptionsRepository = {
  async findManyByClientId(clientId: string, db: DatabaseClient = prisma) {
    const subscriptions = await db.clientPushSubscription.findMany({
      where: { clientId },
      orderBy: { updatedAt: 'desc' },
      select: selectFields,
    });

    return subscriptions.map(mapSubscription);
  },

  async upsertForClient(clientId: string, organizationId: string, payload: SaveClientPushSubscriptionPayload) {
    // Endpoints are globally unique: re-subscribing the same browser after logging in as a
    // different client moves the endpoint instead of failing on the unique index.
    const subscription = await prismaBaseClient.clientPushSubscription.upsert({
      where: { endpoint: payload.endpoint },
      update: {
        clientId,
        organizationId,
        p256dh: payload.p256dh,
        auth: payload.auth,
        expirationTime: payload.expirationTime ?? null,
        userAgent: payload.userAgent,
      },
      create: {
        clientId,
        organizationId,
        endpoint: payload.endpoint,
        p256dh: payload.p256dh,
        auth: payload.auth,
        expirationTime: payload.expirationTime ?? null,
        userAgent: payload.userAgent,
      },
      select: selectFields,
    });

    return mapSubscription(subscription);
  },

  async deleteForClient(clientId: string, endpoint: string, db: DatabaseClient = prisma) {
    const result = await db.clientPushSubscription.deleteMany({ where: { clientId, endpoint } });

    return result.count;
  },

  async deleteByEndpoints(endpoints: string[], db: DatabaseClient = prisma) {
    if (endpoints.length === 0) {
      return 0;
    }

    const result = await db.clientPushSubscription.deleteMany({ where: { endpoint: { in: endpoints } } });

    return result.count;
  },
};

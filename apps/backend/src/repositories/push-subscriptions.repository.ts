import { prisma, type DatabaseClient } from '@/config/database';
import { getTenantContext } from '@/middleware/tenant.middleware';
import { prismaBaseClient } from '@/prisma/client';

export type StoredPushSubscription = {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: string | null;
  userAgent: string | null;
  lastSeenAt: string;
};

type SavePushSubscriptionPayload = {
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime?: Date | null;
  userAgent?: string;
};

const pushSubscriptionSelectFields = {
  id: true,
  userId: true,
  endpoint: true,
  p256dh: true,
  auth: true,
  expirationTime: true,
  userAgent: true,
  lastSeenAt: true,
} as const;

const mapPushSubscription = (subscription: {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  expirationTime: Date | null;
  userAgent: string | null;
  lastSeenAt: Date;
}): StoredPushSubscription => ({
  id: subscription.id,
  userId: subscription.userId,
  endpoint: subscription.endpoint,
  p256dh: subscription.p256dh,
  auth: subscription.auth,
  expirationTime: subscription.expirationTime?.toISOString() ?? null,
  userAgent: subscription.userAgent,
  lastSeenAt: subscription.lastSeenAt.toISOString(),
});

export const pushSubscriptionsRepository = {
  async findManyByUserId(userId: string, db: DatabaseClient = prisma) {
    const subscriptions = await db.pushSubscription.findMany({
      where: {
        userId,
      },
      orderBy: {
        updatedAt: 'desc',
      },
      select: pushSubscriptionSelectFields,
    });

    return subscriptions.map(mapPushSubscription);
  },

  async upsertForUser(userId: string, payload: SavePushSubscriptionPayload) {
    const organizationId = getTenantContext()?.organizationId;
    if (!organizationId) {
      throw new Error('Tenant context is required to save a push subscription.');
    }

    const user = await prismaBaseClient.user.findFirst({
      where: { id: userId, organizationId },
      select: { id: true },
    });
    if (!user) {
      throw new Error('Push subscription user does not belong to the current organization.');
    }

    // Push endpoints are globally unique, so move an existing endpoint when a user
    // switches organizations instead of attempting an organization-scoped insert.
    const subscription = await prismaBaseClient.pushSubscription.upsert({
      where: {
        endpoint: payload.endpoint,
      },
      update: {
        userId,
        organizationId,
        p256dh: payload.p256dh,
        auth: payload.auth,
        expirationTime: payload.expirationTime ?? null,
        userAgent: payload.userAgent,
        lastSeenAt: new Date(),
      },
      create: {
        userId,
        organizationId,
        endpoint: payload.endpoint,
        p256dh: payload.p256dh,
        auth: payload.auth,
        expirationTime: payload.expirationTime ?? null,
        userAgent: payload.userAgent,
        lastSeenAt: new Date(),
      },
      select: pushSubscriptionSelectFields,
    });

    return mapPushSubscription(subscription);
  },

  async deleteForUser(userId: string, endpoint: string, db: DatabaseClient = prisma) {
    const result = await db.pushSubscription.deleteMany({
      where: {
        userId,
        endpoint,
      },
    });

    return result.count;
  },

  async deleteByEndpoints(endpoints: string[], db: DatabaseClient = prisma) {
    if (endpoints.length === 0) {
      return 0;
    }

    const result = await db.pushSubscription.deleteMany({
      where: {
        endpoint: {
          in: endpoints,
        },
      },
    });

    return result.count;
  },
};

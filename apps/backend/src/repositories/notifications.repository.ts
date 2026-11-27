import type { Prisma } from '@prisma/client';
import { prisma, type DatabaseClient } from '@/config/database';
import { mapNotificationRecord, notificationSelectFields } from '@/repositories/mappers';

type CreateNotificationPayload = {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

export const notificationsRepository = {
  async findManyForUser(userId: string, limit = 10, db: DatabaseClient = prisma) {
    const notifications = await db.notification.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
      select: notificationSelectFields,
    });

    return notifications.map(mapNotificationRecord);
  },

  async markAllReadForUser(userId: string, db: DatabaseClient = prisma) {
    const result = await db.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    return result.count;
  },

  async createMany(payloads: CreateNotificationPayload[], db: DatabaseClient = prisma) {
    const notifications = await Promise.all(
      payloads.map((payload) =>
        db.notification.create({
          data: {
            userId: payload.userId,
            type: payload.type,
            title: payload.title,
            body: payload.body,
            data: payload.data as Prisma.InputJsonValue | undefined,
          },
          select: notificationSelectFields,
        })
      )
    );

    return notifications.map(mapNotificationRecord);
  },
};

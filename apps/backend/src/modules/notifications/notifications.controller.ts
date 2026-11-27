import type { NextFunction, Request, Response } from 'express';
import { notificationsService } from '@/services/notifications.service';

const parseLimit = (value: unknown) => {
  const parsed = Number(value ?? 10);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return 10;
  }

  return Math.min(parsed, 50);
};

export const notificationsController = {
  async list(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await notificationsService.listForUser(request.user!.id, parseLimit(request.query.limit)),
      });
    } catch (error) {
      next(error);
    }
  },

  async markAllRead(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: {
          updatedCount: await notificationsService.markAllReadForUser(request.user!.id),
        },
      });
    } catch (error) {
      next(error);
    }
  },
};

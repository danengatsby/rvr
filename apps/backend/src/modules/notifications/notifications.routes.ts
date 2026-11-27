import { Router } from 'express';
import { notificationsController } from '@/modules/notifications/notifications.controller';

export const notificationsRouter = Router();

notificationsRouter.get('/', notificationsController.list);
notificationsRouter.post('/read-all', notificationsController.markAllRead);

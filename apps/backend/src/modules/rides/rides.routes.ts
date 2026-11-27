import { Router } from 'express';
import { ridesController } from '@/modules/rides/presentation/rides.controller';

export const ridesRouter = Router();

ridesRouter.get('/', ridesController.list);
ridesRouter.post('/', ridesController.create);
ridesRouter.get('/active', ridesController.active);
ridesRouter.get('/stats', ridesController.stats);
ridesRouter.get('/:id/tracking-link', ridesController.trackingLink);
ridesRouter.get('/:id/history', ridesController.history);
ridesRouter.get('/:id', ridesController.getById);
ridesRouter.post('/:id/rating', ridesController.rate);
ridesRouter.put('/:id/status', ridesController.updateStatus);
ridesRouter.post('/:id/assign', ridesController.assign);
ridesRouter.post('/:id/reassign', ridesController.reassign);
ridesRouter.post('/:id/cancel', ridesController.cancel);

import { Router } from 'express';
import { trackingController } from '@/modules/tracking/presentation/tracking.controller';

export const trackingRouter = Router();

trackingRouter.get('/:token', trackingController.show);
trackingRouter.get('/:token/status', trackingController.status);

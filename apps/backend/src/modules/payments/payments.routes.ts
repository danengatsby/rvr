import { Router } from 'express';
import { paymentsController } from '@/modules/payments/payments.controller';
import { requireRoles } from '@/modules/auth/rbac.middleware';

export const paymentsRouter = Router();

paymentsRouter.post('/create-intent', paymentsController.createIntent);
paymentsRouter.get('/:rideId', paymentsController.getByRideId);
paymentsRouter.post('/:rideId/refund', requireRoles('SUPER_ADMIN', 'ADMIN'), paymentsController.refund);

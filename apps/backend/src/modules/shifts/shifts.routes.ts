import { Router } from 'express';
import { requireRoles } from '@/modules/auth/rbac.middleware';
import { shiftsController } from '@/modules/shifts/presentation/shifts.controller';

export const shiftsRouter = Router();

shiftsRouter.get('/templates', shiftsController.listTemplates);
shiftsRouter.post('/templates', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'), shiftsController.createTemplate);
shiftsRouter.get('/', shiftsController.list);
shiftsRouter.post('/', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'), shiftsController.create);
shiftsRouter.put('/:id', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'), shiftsController.update);
shiftsRouter.delete('/:id', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'), shiftsController.remove);
shiftsRouter.post('/:id/check-in', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'), shiftsController.checkIn);
shiftsRouter.post('/:id/check-out', requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'), shiftsController.checkOut);

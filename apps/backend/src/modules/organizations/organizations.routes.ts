import { Router } from 'express';
import { organizationsController } from '@/modules/organizations/presentation/organizations.controller';

export const organizationsRouter = Router();

organizationsRouter.get('/', organizationsController.list);
organizationsRouter.post('/', organizationsController.create);
organizationsRouter.get('/:id', organizationsController.getById);
organizationsRouter.put('/:id', organizationsController.update);
organizationsRouter.post('/:id/suspend', organizationsController.suspend);
organizationsRouter.delete('/:id', organizationsController.remove);
organizationsRouter.get('/:id/stats', organizationsController.stats);

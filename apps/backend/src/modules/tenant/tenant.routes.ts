import { Router } from 'express';
import { tenantController } from '@/modules/tenant/presentation/tenant.controller';

export const tenantRouter = Router();

tenantRouter.get('/settings', tenantController.getSettings);
tenantRouter.put('/settings', tenantController.updateSettings);

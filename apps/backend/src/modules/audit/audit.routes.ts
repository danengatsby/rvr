import { Router } from 'express';
import { auditController } from '@/modules/audit/presentation/audit.controller';

export const auditRouter = Router();

auditRouter.get('/', auditController.list);

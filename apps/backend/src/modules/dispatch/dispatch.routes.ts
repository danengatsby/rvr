import { Router } from 'express';
import { dispatchController } from '@/modules/dispatch/presentation/dispatch.controller';

export const dispatchRouter = Router();

dispatchRouter.get('/overview', dispatchController.overview);

import { Router } from 'express';
import { dispatchController } from '@/modules/dispatch/presentation/dispatch.controller';
import { createPlacesRouter } from '@/modules/places/places.routes';

export const dispatchRouter = Router();

dispatchRouter.get('/overview', dispatchController.overview);
dispatchRouter.get('/clients/lookup', dispatchController.clientLookup);
dispatchRouter.use('/places', createPlacesRouter());

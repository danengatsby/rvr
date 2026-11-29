import { Router } from 'express';
import { placesRateLimiter } from '@/middleware/rate-limit.middleware';
import { placesController } from '@/modules/places/places.controller';

/** Mount after the caller's authentication middleware. */
export const createPlacesRouter = () => {
  const router = Router();

  router.use(placesRateLimiter);
  router.get('/autocomplete', placesController.autocomplete);
  router.get('/reverse', placesController.reverse);
  router.get('/:placeId', placesController.details);

  return router;
};

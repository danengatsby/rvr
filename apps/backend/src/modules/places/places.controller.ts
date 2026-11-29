import type { NextFunction, Request, Response } from 'express';
import { placeDetailsQuerySchema, placesAutocompleteQuerySchema, reverseGeocodeQuerySchema } from '@taxi/shared';
import { placesService } from '@/services/places.service';

/** Address search shared by the client app and the dispatch panel; mounted behind each one's auth. */
export const placesController = {
  async autocomplete(request: Request, response: Response, next: NextFunction) {
    try {
      const query = placesAutocompleteQuerySchema.parse(request.query);
      response.json({
        data: await placesService.autocomplete(query.q, query.sessionToken, request.tenant?.organizationId),
      });
    } catch (error) {
      next(error);
    }
  },

  async details(request: Request, response: Response, next: NextFunction) {
    try {
      const query = placeDetailsQuerySchema.parse(request.query);
      response.json({ data: await placesService.getPlace(request.params.placeId, query.sessionToken) });
    } catch (error) {
      next(error);
    }
  },

  async reverse(request: Request, response: Response, next: NextFunction) {
    try {
      const query = reverseGeocodeQuerySchema.parse(request.query);
      response.json({ data: await placesService.reverseGeocode(query.lat, query.lng) });
    } catch (error) {
      next(error);
    }
  },
};

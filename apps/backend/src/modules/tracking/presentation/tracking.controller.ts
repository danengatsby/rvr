import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '@/shared/domain/domain.error';
import { trackingService } from '@/modules/tracking/tracking.service';

export const trackingController = {
  async show(request: Request, response: Response, next: NextFunction) {
    try {
      const trackingState = await trackingService.getPublicTrackingState(
        request.params.token,
        request.tenant?.organizationId
      );

      if (!trackingState) {
        throw new NotFoundError('Linkul public de tracking nu este valid sau a expirat.', 'TRACKING_LINK_INVALID');
      }

      response.json({ data: trackingState });
    } catch (error) {
      next(error);
    }
  },

  async status(request: Request, response: Response, next: NextFunction) {
    try {
      const trackingState = await trackingService.getPublicTrackingStatus(
        request.params.token,
        request.tenant?.organizationId
      );

      if (!trackingState) {
        throw new NotFoundError('Statusul public de tracking nu este disponibil.', 'TRACKING_STATUS_UNAVAILABLE');
      }

      response.json({ data: trackingState });
    } catch (error) {
      next(error);
    }
  },
};

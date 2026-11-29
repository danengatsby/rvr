import type { NextFunction, Request, Response } from 'express';
import { driverAppService } from '@/modules/driver-app/driver-app.service';

export const driverAppController = {
  async me(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.getDriverProfile(request.user!.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async activeRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.getActiveRide(request.user!.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async publishLocation(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await driverAppService.publishLocation(request.user!.id, request.body),
      });
    } catch (error) {
      next(error);
    }
  },

  async publishLocationBatch(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await driverAppService.publishLocationBatch(request.user!.id, request.body),
      });
    } catch (error) {
      next(error);
    }
  },

  async setAvailability(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.setAvailability(request.user!.id, request.body?.status),
      });
    } catch (error) {
      next(error);
    }
  },

  async pushConfig(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.getPushConfig(),
      });
    } catch (error) {
      next(error);
    }
  },

  async savePushSubscription(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await driverAppService.savePushSubscription(request.user!.id, request.body, {
          userAgent: request.get('user-agent') ?? undefined,
        }),
      });
    } catch (error) {
      next(error);
    }
  },

  async deletePushSubscription(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.deletePushSubscription(request.user!.id, request.body),
      });
    } catch (error) {
      next(error);
    }
  },

  async acceptRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.acceptRide(request.user!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async rejectRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.rejectRide(request.user!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async markArrived(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.markArrived(request.user!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async startRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.startRide(request.user!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async completeRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverAppService.completeRide(request.user!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },
};

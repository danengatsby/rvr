import type { NextFunction, Request, Response } from 'express';
import { geoConfigService } from '@/services/geo-config.service';

export const mapConfigController = {
  async get(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await geoConfigService.resolveMapConfig(request.tenant?.organizationId),
      });
    } catch (error) {
      next(error);
    }
  },
};

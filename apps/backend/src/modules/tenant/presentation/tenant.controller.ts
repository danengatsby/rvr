import type { NextFunction, Request, Response } from 'express';
import { tenantSettingsUpdateSchema } from '@taxi/shared';
import { ForbiddenError } from '@/shared/domain/domain.error';
import { tenantService } from '@/modules/tenant/tenant.service';

const getCurrentOrganizationId = (request: Request) => {
  const organizationId =
    request.user?.role === 'SUPER_ADMIN'
      ? request.tenant?.organizationId
      : request.user?.organizationId;

  if (!organizationId) {
    throw new ForbiddenError('Sesiunea curentă nu este asociată unei organizații.', 'TENANT_SESSION_REQUIRED');
  }

  return organizationId;
};

export const tenantController = {
  async getSettings(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await tenantService.getCurrentSettings(getCurrentOrganizationId(request)),
      });
    } catch (error) {
      next(error);
    }
  },

  async getBranding(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await tenantService.getBranding(getCurrentOrganizationId(request)) });
    } catch (error) {
      next(error);
    }
  },

  async updateSettings(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await tenantService.updateCurrentSettings(
          getCurrentOrganizationId(request),
          tenantSettingsUpdateSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },
};

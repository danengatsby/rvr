import {
  superAdminCommercialUpdateSchema,
  superAdminSubscriptionCheckoutSchema,
  superAdminSubscriptionPreviewSchema,
  superAdminSubscriptionPortalSchema,
  superAdminSubscriptionSyncSchema,
} from '@taxi/shared';
import type { NextFunction, Request, Response } from 'express';
import { superAdminService } from '@/modules/super-admin/super-admin.service';

export const superAdminController = {
  async billing(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.getBillingOverview(),
      });
    } catch (error) {
      next(error);
    }
  },

  async systemHealth(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.getSystemHealth(),
      });
    } catch (error) {
      next(error);
    }
  },

  async commercialOverview(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.getCommercialOverview(),
      });
    } catch (error) {
      next(error);
    }
  },

  async commercialProfile(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.getCommercialProfile(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async previewSubscription(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.previewSubscriptionChange(
          request.params.id,
          superAdminSubscriptionPreviewSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async updateCommercialProfile(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.updateCommercialProfile(
          request.params.id,
          superAdminCommercialUpdateSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async createStripeCheckoutSession(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.createStripeSubscriptionCheckoutSession(
          request.params.id,
          superAdminSubscriptionCheckoutSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async createStripeBillingPortalSession(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.createStripeBillingPortalSession(
          request.params.id,
          superAdminSubscriptionPortalSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async syncStripeSubscription(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await superAdminService.syncStripeSubscriptionState(
          request.params.id,
          superAdminSubscriptionSyncSchema.parse(request.body ?? {})
        ),
      });
    } catch (error) {
      next(error);
    }
  },
};

import type { NextFunction, Request, Response } from 'express';
import { createPaymentIntentSchema, refundPaymentSchema } from '@taxi/shared';
import { paymentsService } from '@/modules/payments/payments.service';

export const paymentsController = {
  async createIntent(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = createPaymentIntentSchema.parse(request.body);

      response.json({
        data: await paymentsService.createPaymentIntent(payload.rideId, payload.receiptEmail),
      });
    } catch (error) {
      next(error);
    }
  },

  async getByRideId(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await paymentsService.getByRideId(request.params.rideId),
      });
    } catch (error) {
      next(error);
    }
  },

  async refund(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = refundPaymentSchema.parse(request.body);

      response.json({
        data: await paymentsService.refundPayment(request.params.rideId, payload.reason, request.user!.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async webhook(request: Request, response: Response, next: NextFunction) {
    try {
      const signature = request.headers['stripe-signature'];
      const rawBody = Buffer.isBuffer(request.body) ? request.body : Buffer.from(JSON.stringify(request.body ?? {}));

      response.json({
        data: await paymentsService.handleStripeWebhook(
          rawBody,
          Array.isArray(signature) ? signature[0] : signature
        ),
      });
    } catch (error) {
      next(error);
    }
  },
};

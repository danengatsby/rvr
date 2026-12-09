import type { NextFunction, Request, Response } from 'express';
import {
  createPaymentIntentSchema,
  clientSavedAddressCreateSchema,
  clientPriceEstimateSchema,
  clientRideCreateSchema,
  pushSubscriptionInputSchema,
  rideRatingSchema,
  type ClientAppConfig,
  sendClientOtpSchema,
  verifyClientOtpSchema,
} from '@taxi/shared';
import { z } from 'zod';
import { env } from '@/config/env';
import { clientAuthService } from '@/modules/client/client-auth.service';
import { clientService } from '@/modules/client/client.service';
import { rideGateway } from '@/websocket/ride.gateway';
import { trackingService } from '@/modules/tracking/tracking.service';
import { cardPreauthService } from '@/modules/payments/card-preauth.service';
import { webPushService } from '@/services/web-push.service';

const deletePushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
});

const clientRefreshCookieName = 'client_refresh_token';
const clientRefreshCookiePath = '/api/client/auth';
const clientRefreshCookieMaxAgeMs = (() => {
  const value = env.CLIENT_REFRESH_TOKEN_EXPIRES_IN;
  const match = /^([1-9]\d*)([smhd])$/.exec(value);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const multiplier = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2] as 's' | 'm' | 'h' | 'd'];
  return Number(match[1]) * multiplier;
})();

const refreshCookieOptions = (request: Request) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure:
    env.NODE_ENV === 'production' &&
    (request.secure || request.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https'),
  path: clientRefreshCookiePath,
  maxAge: clientRefreshCookieMaxAgeMs,
});

const clearRefreshCookie = (response: Response, request: Request) => {
  const { maxAge: _maxAge, ...options } = refreshCookieOptions(request);
  response.clearCookie(clientRefreshCookieName, options);
};

export const clientController = {
  /** Public: what the app can offer, read at start-up so keys are not baked into the build. */
  config(_request: Request, response: Response) {
    const push = webPushService.getPublicConfig();
    const data: ClientAppConfig = {
      cardPaymentsEnabled: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PUBLISHABLE_KEY),
      cardPreauthEnabled: cardPreauthService.isEnabled(),
      stripePublishableKey: env.STRIPE_PUBLISHABLE_KEY || undefined,
      pushEnabled: push.enabled,
      pushPublicKey: push.publicKey,
    };

    response.json({ data });
  },

  async preauthorizeCard(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await clientService.preauthorizeCard(
          request.clientAuth!.id,
          request.clientAuth!.organizationId,
          clientPriceEstimateSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async savePushSubscription(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = pushSubscriptionInputSchema.parse(request.body);
      await webPushService.saveClientSubscription(request.clientAuth!.id, request.clientAuth!.organizationId, {
        endpoint: payload.endpoint,
        keys: payload.keys,
        expirationTime: typeof payload.expirationTime === 'number' ? new Date(payload.expirationTime) : null,
        userAgent: request.get('user-agent')?.slice(0, 255),
      });
      response.status(201).json({ data: { enabled: true } });
    } catch (error) {
      next(error);
    }
  },

  async deletePushSubscription(request: Request, response: Response, next: NextFunction) {
    try {
      const { endpoint } = deletePushSubscriptionSchema.parse(request.body);
      await webPushService.deleteClientSubscription(request.clientAuth!.id, endpoint);
      response.json({ data: { enabled: false } });
    } catch (error) {
      next(error);
    }
  },

  async sendOtp(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientAuthService.sendOtp(sendClientOtpSchema.parse(request.body).phone, request.tenant!.organizationId),
      });
    } catch (error) {
      next(error);
    }
  },

  async verifyOtp(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = verifyClientOtpSchema.parse(request.body);
      const session = await clientAuthService.verifyOtp({
        ...payload,
        organizationId: request.tenant!.organizationId,
      });
      const { refreshToken, ...publicSession } = session;

      if (refreshToken) {
        response.cookie(clientRefreshCookieName, refreshToken, refreshCookieOptions(request));
      }

      response.json({ data: publicSession });
    } catch (error) {
      next(error);
    }
  },

  async refresh(request: Request, response: Response, next: NextFunction) {
    try {
      const session = await clientAuthService.refresh(
        request.cookies?.[clientRefreshCookieName],
        request.tenant!.organizationId
      );

      if (!session) {
        response.status(401).json({ message: 'Client session expired' });
        return;
      }

      response.cookie(clientRefreshCookieName, session.refreshToken, refreshCookieOptions(request));
      response.json({ data: { accessToken: session.accessToken, client: session.client } });
    } catch (error) {
      next(error);
    }
  },

  async logout(request: Request, response: Response, next: NextFunction) {
    try {
      await clientAuthService.revokeRefreshToken(request.cookies?.[clientRefreshCookieName]);
      clearRefreshCookie(response, request);
      response.json({ data: { loggedOut: true } });
    } catch (error) {
      next(error);
    }
  },

  async profile(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.getProfile(request.clientAuth!.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async savedAddresses(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.listSavedAddresses(request.clientAuth!.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async createSavedAddress(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await clientService.createSavedAddress(
          request.clientAuth!.id,
          clientSavedAddressCreateSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async useSavedAddress(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.markSavedAddressUsed(request.clientAuth!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async deleteSavedAddress(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.deleteSavedAddress(request.clientAuth!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async priceEstimate(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = clientPriceEstimateSchema.parse(request.method === 'GET' ? request.query : request.body);

      response.json({
        data: await clientService.getPriceEstimate(payload),
      });
    } catch (error) {
      next(error);
    }
  },

  async createRide(request: Request, response: Response, next: NextFunction) {
    try {
      const ride = await clientService.createRide(request.clientAuth!.id, clientRideCreateSchema.parse(request.body));

      await trackingService.syncRideTracking(ride, request.tenant?.organizationId);
      rideGateway.emitUpdated(ride);
      response.status(201).json({
        data: ride,
      });
    } catch (error) {
      next(error);
    }
  },

  async history(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.listRideHistory(request.clientAuth!.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async getRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.getRide(request.clientAuth!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async paymentDetails(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.getRidePayment(request.clientAuth!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async createPaymentIntent(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = createPaymentIntentSchema.parse({
        rideId: request.params.id,
        receiptEmail: request.body?.receiptEmail,
      });

      response.json({
        data: await clientService.createRidePaymentIntent(
          request.clientAuth!.id,
          payload.rideId,
          payload.receiptEmail
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async syncPayment(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.syncRidePayment(request.clientAuth!.id, request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async trackingState(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.getRideTrackingState(request.clientAuth!.id, request.params.id, request.tenant?.organizationId),
      });
    } catch (error) {
      next(error);
    }
  },

  async cancelRide(request: Request, response: Response, next: NextFunction) {
    try {
      const ride = await clientService.cancelRide(request.clientAuth!.id, request.params.id);

      await trackingService.syncRideTracking(ride, request.tenant?.organizationId);
      rideGateway.emitUpdated(ride);
      response.json({
        data: ride,
      });
    } catch (error) {
      next(error);
    }
  },

  async rateRide(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await clientService.submitRideRating(
          request.clientAuth!.id,
          request.params.id,
          rideRatingSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async invoices(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await clientService.listInvoices(request.clientAuth!.id),
      });
    } catch (error) {
      next(error);
    }
  },
};

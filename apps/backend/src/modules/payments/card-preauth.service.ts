import type Stripe from 'stripe';
import type { ClientCardPreauthorization, RideRecord } from '@taxi/shared';
import { prisma, type DatabaseClient } from '@/config/database';
import { env } from '@/config/env';
import { getStripeClient } from '@/services/stripe.client';
import { ConflictError, ForbiddenError } from '@/shared/domain/domain.error';
import { logger } from '@/utils/logger';

/**
 * Card pre-authorization for client rides: the fare is held on the card before the ride is
 * ordered, captured when the ride completes and released when it is cancelled.
 *
 * Flow: preauthorize() → client confirms the card with Stripe.js (status "requires_capture")
 * → assertUsableForRide() + attachToRide() when the ride is created → captureForCompletedRide()
 * or releaseForCancelledRide() from the ride outbox handlers.
 */
export const RIDE_PREAUTH_PURPOSE = 'ride-preauth';
export const CARD_PREAUTH_STATUS = 'requires_capture';

const toMinorUnits = (amount: number) => Math.round(amount * 100);

const isStripeError = (error: unknown, code: string) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === code;

export const cardPreauthService = {
  isEnabled() {
    return Boolean(env.STRIPE_CARD_PREAUTH_ENABLED && env.STRIPE_SECRET_KEY && env.STRIPE_PUBLISHABLE_KEY);
  },

  async preauthorize(input: {
    clientId: string;
    organizationId: string;
    amount: number;
  }): Promise<ClientCardPreauthorization> {
    if (!this.isEnabled()) {
      throw new ConflictError('Plata cu cardul la comandă nu este activă.', 'CARD_PREAUTH_DISABLED');
    }

    const paymentIntent = await getStripeClient().paymentIntents.create({
      amount: toMinorUnits(input.amount),
      currency: 'ron',
      capture_method: 'manual',
      payment_method_types: ['card'],
      description: 'Cursă taxi (sumă blocată până la finalul cursei)',
      metadata: {
        purpose: RIDE_PREAUTH_PURPOSE,
        clientId: input.clientId,
        organizationId: input.organizationId,
        quotedPrice: input.amount.toFixed(2),
      },
    });

    if (!paymentIntent.client_secret) {
      throw new ConflictError('Stripe nu a returnat datele pentru confirmarea cardului.', 'STRIPE_CLIENT_SECRET_MISSING');
    }

    return {
      paymentIntentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      amount: input.amount,
    };
  },

  /** Checks that the intent belongs to this client, is authorized and covers the fare. */
  async assertUsableForRide(paymentIntentId: string, clientId: string, price: number) {
    const stripe = getStripeClient();
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.metadata.purpose !== RIDE_PREAUTH_PURPOSE || paymentIntent.metadata.clientId !== clientId) {
      throw new ForbiddenError('Autorizarea cardului nu aparține acestui cont.', 'CARD_PREAUTH_INVALID');
    }

    if (paymentIntent.metadata.rideId) {
      throw new ConflictError('Autorizarea cardului a fost deja folosită pentru o cursă.', 'CARD_PREAUTH_ALREADY_USED');
    }

    if (paymentIntent.status !== CARD_PREAUTH_STATUS) {
      throw new ConflictError('Cardul nu a fost autorizat. Încearcă din nou.', 'CARD_PREAUTH_NOT_AUTHORIZED');
    }

    if (paymentIntent.amount_capturable < toMinorUnits(price)) {
      await this.release(paymentIntent.id);
      throw new ConflictError(
        'Prețul s-a schimbat între timp. Confirmă din nou plata cu cardul.',
        'CARD_PREAUTH_PRICE_CHANGED'
      );
    }

    return paymentIntent;
  },

  /** Links the held amount to the new ride so completion captures it. */
  async attachToRide(paymentIntent: Stripe.PaymentIntent, ride: RideRecord) {
    await getStripeClient().paymentIntents.update(paymentIntent.id, {
      description: `Cursa taxi #${ride.id.slice(-6).toUpperCase()}`,
      metadata: { ...paymentIntent.metadata, rideId: ride.id },
    });

    await prisma.payment.create({
      data: {
        rideId: ride.id,
        amount: paymentIntent.amount / 100,
        method: 'CARD',
        status: 'PENDING',
        stripePaymentIntentId: paymentIntent.id,
        stripeClientSecret: paymentIntent.client_secret,
        stripeStatus: CARD_PREAUTH_STATUS,
      },
    });
  },

  /** Frees the held amount; safe to call on an intent that is already cancelled. */
  async release(paymentIntentId: string) {
    try {
      await getStripeClient().paymentIntents.cancel(paymentIntentId, { cancellation_reason: 'abandoned' });
    } catch (error) {
      if (isStripeError(error, 'payment_intent_unexpected_state')) {
        return;
      }

      logger.warn('Could not release card pre-authorization', { paymentIntentId, error });
    }
  },

  /**
   * Captures the held amount for a completed ride. Returns false when the ride was not
   * pre-authorized. Throws on Stripe errors so the outbox event is retried.
   */
  async captureForCompletedRide(rideId: string, finalPrice: number, db: DatabaseClient = prisma) {
    const payment = await db.payment.findUnique({
      where: { rideId },
      select: { stripePaymentIntentId: true, stripeStatus: true },
    });

    if (!payment?.stripePaymentIntentId || payment.stripeStatus !== CARD_PREAUTH_STATUS) {
      return false;
    }

    const stripe = getStripeClient();
    let paymentIntent = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);

    if (paymentIntent.status === CARD_PREAUTH_STATUS) {
      // Never capture more than was held; the fare is fixed at order time, so they normally match.
      const amountToCapture = Math.min(toMinorUnits(finalPrice), paymentIntent.amount_capturable);
      paymentIntent = await stripe.paymentIntents.capture(
        paymentIntent.id,
        { amount_to_capture: amountToCapture },
        { idempotencyKey: `ride-capture:${rideId}` }
      );
    }

    if (paymentIntent.status !== 'succeeded') {
      throw new Error(`Card capture for ride ${rideId} ended in status ${paymentIntent.status}`);
    }

    await db.payment.update({
      where: { rideId },
      data: { stripeStatus: paymentIntent.status },
    });

    return true;
  },

  /** Releases the held amount when a pre-authorized ride is cancelled. */
  async releaseForCancelledRide(rideId: string, db: DatabaseClient = prisma) {
    const payment = await db.payment.findUnique({
      where: { rideId },
      select: { stripePaymentIntentId: true, stripeStatus: true },
    });

    if (!payment?.stripePaymentIntentId || payment.stripeStatus !== CARD_PREAUTH_STATUS) {
      return false;
    }

    await this.release(payment.stripePaymentIntentId);
    await db.payment.update({
      where: { rideId },
      data: {
        status: 'FAILED',
        stripeStatus: 'canceled',
        failureReason: 'Cursa a fost anulată; suma blocată pe card a fost eliberată.',
      },
    });

    return true;
  },
};

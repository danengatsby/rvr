import { Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { prisma, runInTransaction } from '@/config/database';
import { billingService } from '@/modules/billing/billing.service';
import { superAdminService } from '@/modules/super-admin/super-admin.service';
import { paymentsRepository } from '@/repositories/payments.repository';
import {
  ConflictError,
  DomainError,
  NotFoundError,
  ServiceUnavailableError,
  UnprocessableEntityError,
} from '@/shared/domain/domain.error';
import type { PaymentMethod } from '@/types/models.types';
import { logger } from '@/utils/logger';
import { emailService } from '@/services/email.service';
import { getStripeClient, getStripeWebhookSecret, stripeClientTesting } from '@/services/stripe.client';
import { RIDE_PREAUTH_PURPOSE } from '@/modules/payments/card-preauth.service';

const getRideIdFromIntent = (paymentIntent: Stripe.PaymentIntent) => {
  const rideId = paymentIntent.metadata.rideId;

  if (!rideId) {
    throw new UnprocessableEntityError('Stripe payment intent missing rideId metadata', 'STRIPE_RIDE_ID_MISSING');
  }

  return rideId;
};

const normalizeStripeAmount = (paymentIntent: Stripe.PaymentIntent) =>
  (paymentIntent.amount_received > 0 ? paymentIntent.amount_received : paymentIntent.amount) / 100;

const getReceiptEmailFromIntent = (paymentIntent: Stripe.PaymentIntent) =>
  paymentIntent.receipt_email ?? paymentIntent.metadata.receiptEmail ?? undefined;

const resolveChargeId = (paymentIntent: Stripe.PaymentIntent) => {
  if (!paymentIntent.latest_charge) {
    return null;
  }

  if (typeof paymentIntent.latest_charge === 'string') {
    return paymentIntent.latest_charge;
  }

  return paymentIntent.latest_charge.id;
};

const getReceiptUrlFromExpandedCharge = (paymentIntent: Stripe.PaymentIntent) => {
  if (!paymentIntent.latest_charge || typeof paymentIntent.latest_charge === 'string') {
    return null;
  }

  return paymentIntent.latest_charge.receipt_url ?? null;
};

const resolveReceiptUrl = async (paymentIntent: Stripe.PaymentIntent) => {
  const expandedReceiptUrl = getReceiptUrlFromExpandedCharge(paymentIntent);

  if (expandedReceiptUrl) {
    return expandedReceiptUrl;
  }

  const chargeId = resolveChargeId(paymentIntent);

  if (!chargeId) {
    return null;
  }

  try {
    const charge = await getStripeClient().charges.retrieve(chargeId);
    return charge.receipt_url ?? null;
  } catch (error) {
    logger.warn('Could not retrieve Stripe charge receipt URL', {
      chargeId,
      error: error instanceof Error ? error.message : String(error),
    });

    return null;
  }
};

const syncCompletedPaymentSideEffects = async (payment: Awaited<ReturnType<typeof paymentsRepository.findByRideId>>, receiptEmail?: string) => {
  if (!payment || payment.status !== 'COMPLETED') {
    return payment;
  }

  let requiresRefresh = false;

  try {
    await billingService.issueInvoiceForRide(payment.rideId);
    requiresRefresh = true;
  } catch (error) {
    logger.warn('Automatic invoice issue skipped after payment completion', {
      rideId: payment.rideId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  if (receiptEmail && !payment.receiptSentAt) {
    await paymentsService.sendReceipt(payment.id, receiptEmail);
    requiresRefresh = true;
  }

  return requiresRefresh ? paymentsRepository.findByRideId(payment.rideId) : payment;
};

export const paymentsService = {
  async createForRide(rideId: string, amount: number, method: PaymentMethod = 'CARD') {
    return paymentsRepository.createForRide(rideId, amount, method);
  },

  async getByRideId(rideId: string) {
    return paymentsRepository.findByRideId(rideId);
  },

  async createPaymentIntent(rideId: string, receiptEmail?: string) {
    const ride = await prisma.ride.findUnique({
      where: { id: rideId },
      include: {
        payment: true,
      },
    });

    if (!ride) {
      throw new NotFoundError(`Ride ${rideId} was not found`, 'RIDE_NOT_FOUND');
    }

    if (ride.status !== 'COMPLETED') {
      throw new ConflictError('Plata cu cardul este disponibilă doar după finalizarea cursei.', 'RIDE_NOT_COMPLETED');
    }

    const amount = Number(ride.price ?? 0);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new UnprocessableEntityError('Cursa nu are o valoare validă pentru plată.', 'PAYMENT_AMOUNT_INVALID');
    }

    const payment = ride.payment
      ? await paymentsRepository.findByRideId(rideId)
      : await paymentsRepository.createForRide(rideId, amount, 'CARD');

    if (!payment) {
      throw new ServiceUnavailableError('Nu am putut inițializa înregistrarea plății.', 'PAYMENT_RECORD_UNAVAILABLE');
    }

    if (payment.status === 'COMPLETED') {
      throw new ConflictError('Plata a fost deja finalizată pentru această cursă.', 'PAYMENT_ALREADY_COMPLETED');
    }

    if (payment.status === 'REFUNDED') {
      throw new ConflictError('Plata a fost deja rambursată pentru această cursă.', 'PAYMENT_ALREADY_REFUNDED');
    }

    if (payment.stripePaymentIntentId && payment.stripeClientSecret) {
      return {
        clientSecret: payment.stripeClientSecret,
      };
    }

    const paymentIntent = await getStripeClient().paymentIntents.create({
      amount: Math.round(amount * 100),
      currency: 'ron',
      automatic_payment_methods: {
        enabled: true,
      },
      description: `Cursa taxi #${rideId.slice(-6).toUpperCase()}`,
      receipt_email: receiptEmail,
      metadata: {
        rideId,
        platform: 'taxi-platform',
        ...(receiptEmail ? { receiptEmail } : {}),
      },
    });

    if (!paymentIntent.client_secret) {
      throw new ServiceUnavailableError('Stripe nu a returnat un client secret pentru PaymentIntent.', 'STRIPE_CLIENT_SECRET_MISSING');
    }

    await paymentsRepository.setStripePaymentIntent({
      rideId,
      stripePaymentIntentId: paymentIntent.id,
      stripeClientSecret: paymentIntent.client_secret,
      stripeStatus: paymentIntent.status,
    });

    return {
      clientSecret: paymentIntent.client_secret,
    };
  },

  async syncPaymentIntentStatus(rideId: string) {
    const payment = await paymentsRepository.findByRideId(rideId);

    if (!payment) {
      throw new NotFoundError(`Payment for ride ${rideId} was not found`, 'PAYMENT_NOT_FOUND');
    }

    const stripePaymentIntentId = payment.stripePaymentIntentId ?? payment.stripePaymentId;

    if (!stripePaymentIntentId) {
      throw new ConflictError('Nu există un PaymentIntent Stripe asociat acestei curse.', 'NO_PAYMENT_INTENT');
    }

    const paymentIntent = await getStripeClient().paymentIntents.retrieve(stripePaymentIntentId, {
      expand: ['latest_charge'],
    });
    const stripeEventCreatedAt = new Date(paymentIntent.created * 1000);
    const receiptEmail = getReceiptEmailFromIntent(paymentIntent);

    if (paymentIntent.status === 'succeeded') {
      const syncResult = await paymentsRepository.syncStripePayment({
        rideId,
        amount: normalizeStripeAmount(paymentIntent),
        stripePaymentId: paymentIntent.id,
        stripeEventId: `manual_sync:${paymentIntent.id}:succeeded`,
        stripeEventType: 'payment_intent.sync_succeeded',
        stripeEventCreatedAt,
        stripeStatus: paymentIntent.status,
        status: 'COMPLETED',
        paidAt: stripeEventCreatedAt,
        stripePaymentMethodId: typeof paymentIntent.payment_method === 'string' ? paymentIntent.payment_method : null,
        receiptUrl: await resolveReceiptUrl(paymentIntent),
      });

      return syncCompletedPaymentSideEffects(syncResult.payment, receiptEmail);
    }

    if (paymentIntent.status === 'requires_payment_method' || paymentIntent.status === 'canceled') {
      const syncResult = await paymentsRepository.syncStripePayment({
        rideId,
        amount: normalizeStripeAmount(paymentIntent),
        stripePaymentId: paymentIntent.id,
        stripeEventId: `manual_sync:${paymentIntent.id}:failed:${paymentIntent.status}`,
        stripeEventType: 'payment_intent.sync_failed',
        stripeEventCreatedAt,
        stripeStatus: paymentIntent.status,
        status: 'FAILED',
        failureReason: paymentIntent.last_payment_error?.message ?? 'Plata nu a fost confirmată de Stripe.',
      });

      return syncResult.payment;
    }

    return paymentsRepository.setStripePaymentIntent({
      rideId,
      stripePaymentIntentId: paymentIntent.id,
      stripeClientSecret: paymentIntent.client_secret ?? payment.stripeClientSecret ?? null,
      stripeStatus: paymentIntent.status,
    });
  },

  async refundPayment(rideId: string, reason: string, adminId: string) {
    const payment = await paymentsRepository.findByRideId(rideId);

    if (!payment) {
      throw new NotFoundError(`Payment for ride ${rideId} was not found`, 'PAYMENT_NOT_FOUND');
    }

    const stripePaymentIntentId = payment.stripePaymentIntentId ?? payment.stripePaymentId;

    if (!stripePaymentIntentId) {
      throw new ConflictError('Nu există un PaymentIntent Stripe asociat acestei curse.', 'NO_PAYMENT_INTENT');
    }

    if (payment.status !== 'COMPLETED') {
      throw new ConflictError('Doar plățile finalizate pot fi rambursate.', 'PAYMENT_NOT_COMPLETED');
    }

    const refund = await getStripeClient().refunds.create({
      payment_intent: stripePaymentIntentId,
      reason: 'requested_by_customer',
      metadata: {
        adminId,
        rideId,
        reason,
      },
    });

    await runInTransaction(async (tx) => {
      await paymentsRepository.markRefunded(
        {
          rideId,
          refundedAt: new Date(),
          refundReason: reason,
          stripeRefundId: refund.id,
        },
        tx
      );

      await tx.auditLog.create({
        data: {
          userId: adminId,
          action: 'PAYMENT_REFUNDED',
          entityType: 'Payment',
          entityId: payment.id,
          newData: {
            rideId,
            refundId: refund.id,
            reason,
          } as Prisma.InputJsonValue,
        },
      });
    });

    return {
      refundId: refund.id,
    };
  },

  async handleStripeWebhook(rawBody: Buffer, signature?: string) {
    if (!signature) {
      throw new DomainError('Stripe signature header is missing', 'STRIPE_SIGNATURE_MISSING', 400);
    }

    let event: Stripe.Event;

    try {
      event = getStripeClient().webhooks.constructEvent(rawBody, signature, getStripeWebhookSecret());
    } catch (error) {
      if (
        error instanceof Stripe.errors.StripeSignatureVerificationError ||
        (error instanceof Error && error.constructor.name === 'StripeSignatureVerificationError')
      ) {
        throw new DomainError('Invalid Stripe webhook signature', 'STRIPE_SIGNATURE_INVALID', 400);
      }

      throw error;
    }

    let syncResult:
      | Awaited<ReturnType<typeof paymentsRepository.syncStripePayment>>
      | undefined;
    let webhookApplied = false;
    let webhookIgnoredReason: string | undefined;

    // A card pre-authorization has no ride until the client confirms the order. Its events
    // (e.g. a declined card) have nothing to update yet and must not fail the webhook.
    if (event.type.startsWith('payment_intent.')) {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;

      if (paymentIntent.metadata?.purpose === RIDE_PREAUTH_PURPOSE && !paymentIntent.metadata.rideId) {
        logger.info('Ignoring Stripe event for a card pre-authorization without a ride', {
          eventId: event.id,
          eventType: event.type,
        });

        return {
          received: true,
          eventType: event.type,
          applied: false,
          ignoredReason: 'preauth_without_ride',
        };
      }
    }

    switch (event.type) {
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        const stripeEventCreatedAt = new Date(event.created * 1000);
        const receiptUrl = await resolveReceiptUrl(paymentIntent);

        syncResult = await paymentsRepository.syncStripePayment({
          rideId: getRideIdFromIntent(paymentIntent),
          amount: normalizeStripeAmount(paymentIntent),
          stripePaymentId: paymentIntent.id,
          stripeEventId: event.id,
          stripeEventType: event.type,
          stripeEventCreatedAt,
          stripeStatus: paymentIntent.status,
          status: 'COMPLETED',
          paidAt: stripeEventCreatedAt,
          stripePaymentMethodId: typeof paymentIntent.payment_method === 'string' ? paymentIntent.payment_method : null,
          receiptUrl,
        });

        const receiptEmail = getReceiptEmailFromIntent(paymentIntent);

        await syncCompletedPaymentSideEffects(syncResult.payment, receiptEmail);
        break;
      }
      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        syncResult = await paymentsRepository.syncStripePayment({
          rideId: getRideIdFromIntent(paymentIntent),
          amount: normalizeStripeAmount(paymentIntent),
          stripePaymentId: paymentIntent.id,
          stripeEventId: event.id,
          stripeEventType: event.type,
          stripeEventCreatedAt: new Date(event.created * 1000),
          stripeStatus: paymentIntent.status,
          status: 'FAILED',
          failureReason: paymentIntent.last_payment_error?.message ?? 'Unknown error',
        });
        break;
      }
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;

        if (!paymentIntentId) {
          logger.warn('Ignoring Stripe refund event without payment_intent reference', {
            eventId: event.id,
          });
          break;
        }

        const payment = await prisma.payment.findFirst({
          where: {
            OR: [{ stripePaymentIntentId: paymentIntentId }, { stripePaymentId: paymentIntentId }],
          },
          select: {
            rideId: true,
          },
        });

        if (!payment) {
          throw new NotFoundError('Payment for Stripe refund event was not found', 'PAYMENT_NOT_FOUND');
        }

        await paymentsRepository.markRefunded({
          rideId: payment.rideId,
          refundedAt: new Date(event.created * 1000),
          stripeRefundId: charge.refunds?.data[0]?.id ?? null,
          refundReason: charge.refunds?.data[0]?.metadata?.reason ?? null,
        });
        break;
      }
      case 'checkout.session.completed':
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscriptionWebhookResult = await superAdminService.handleStripeSubscriptionWebhook(event);
        webhookApplied = subscriptionWebhookResult.applied;
        webhookIgnoredReason = subscriptionWebhookResult.ignoredReason;
        break;
      }
      default:
        logger.info('Ignoring unsupported Stripe webhook event', {
          eventType: event.type,
        });
    }

    if (syncResult && !syncResult.applied) {
      logger.info('Ignored Stripe webhook event after payment ordering check', {
        eventId: event.id,
        eventType: event.type,
        ignoredReason: syncResult.ignoredReason,
        rideId: syncResult.payment.rideId,
      });
    }

    if (!syncResult && webhookIgnoredReason) {
      logger.info('Ignored Stripe webhook event after SaaS subscription check', {
        eventId: event.id,
        eventType: event.type,
        ignoredReason: webhookIgnoredReason,
      });
    }

    return {
      received: true,
      eventType: event.type,
      applied: syncResult?.applied ?? webhookApplied,
      ignoredReason: syncResult?.ignoredReason ?? webhookIgnoredReason,
    };
  },

  async sendReceipt(paymentId: string, recipientEmail: string) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        ride: true,
      },
    });

    if (!payment) {
      throw new NotFoundError(`Payment ${paymentId} was not found`, 'PAYMENT_NOT_FOUND');
    }

    await emailService.send({
      to: recipientEmail,
      template: 'payment-receipt',
      vars: {
        amount: Number(payment.amount).toFixed(2),
        currency: 'RON',
        rideId: payment.rideId.slice(-6).toUpperCase(),
        receiptUrl: payment.receiptUrl ?? undefined,
        date: (payment.paidAt ?? new Date()).toISOString(),
      },
    });

    await paymentsRepository.markReceiptSent(payment.id, new Date());
  },
};

export const paymentsServiceTesting = {
  setStripeClient(client: Stripe | null) {
    stripeClientTesting.setStripeClient(client);
  },
};

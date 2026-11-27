import { Prisma } from '@prisma/client';
import { prisma, type DatabaseClient } from '@/config/database';
import { mapPaymentRecord, paymentSelectFields } from '@/repositories/mappers';
import type { PaymentMethod, PaymentStatus } from '@/types/models.types';

type StripePaymentSyncInput = {
  rideId: string;
  amount: number;
  stripePaymentId: string;
  stripeEventId: string;
  stripeEventType: string;
  stripeEventCreatedAt: Date;
  stripeStatus: string;
  status: Extract<PaymentStatus, 'COMPLETED' | 'FAILED'>;
  paidAt?: Date;
  stripePaymentMethodId?: string | null;
  receiptUrl?: string | null;
  failureReason?: string | null;
};

type SetStripePaymentIntentInput = {
  rideId: string;
  stripePaymentIntentId: string;
  stripeClientSecret: string | null;
  stripeStatus: string | null;
};

type MarkRefundedInput = {
  rideId: string;
  refundedAt: Date;
  refundReason?: string | null;
  stripeRefundId?: string | null;
};

type StripePaymentSyncIgnoredReason = 'duplicate_event' | 'stale_event' | 'regressive_state';

type StripePaymentSyncResult = {
  payment: ReturnType<typeof mapPaymentRecord>;
  applied: boolean;
  ignoredReason?: StripePaymentSyncIgnoredReason;
};

const buildInvoiceNumber = () => `INV-${Date.now()}`;

const paymentSyncStateSelect = Prisma.validator<Prisma.PaymentSelect>()({
  ...paymentSelectFields,
  stripeLastEventId: true,
  stripeLastEventCreatedAt: true,
});

const paymentStatusOrder: Record<PaymentStatus, number> = {
  PENDING: 0,
  FAILED: 1,
  COMPLETED: 2,
  REFUNDED: 3,
};

const isRegressiveStatusTransition = (
  currentStatus: PaymentStatus,
  incomingStatus: StripePaymentSyncInput['status']
) => paymentStatusOrder[currentStatus] > paymentStatusOrder[incomingStatus];

export const paymentsRepository = {
  async findByRideId(rideId: string, db: DatabaseClient = prisma) {
    const payment = await db.payment.findUnique({
      where: { rideId },
      select: paymentSelectFields,
    });

    return payment ? mapPaymentRecord(payment) : null;
  },

  async createForRide(rideId: string, amount: number, method: PaymentMethod = 'CARD', db: DatabaseClient = prisma) {
    const isSettledOffline = method !== 'CARD';
    const paidAt = isSettledOffline ? new Date() : null;
    const invoiceNumber = isSettledOffline ? buildInvoiceNumber() : null;

    const payment = await db.payment.upsert({
      where: { rideId },
      update: {
        amount,
        method,
        status: isSettledOffline ? 'COMPLETED' : 'PENDING',
        stripePaymentId: null,
        stripePaymentIntentId: null,
        stripeClientSecret: null,
        stripePaymentMethodId: null,
        stripeRefundId: null,
        stripeLastEventId: null,
        stripeLastEventType: null,
        stripeLastEventCreatedAt: null,
        stripeStatus: isSettledOffline ? null : 'pending',
        invoiceNumber,
        receiptUrl: null,
        receiptSentAt: null,
        failureReason: null,
        paidAt,
        refundedAt: null,
        refundReason: null,
      },
      create: {
        rideId,
        amount,
        method,
        status: isSettledOffline ? 'COMPLETED' : 'PENDING',
        stripePaymentId: null,
        stripePaymentIntentId: null,
        stripeClientSecret: null,
        stripePaymentMethodId: null,
        stripeRefundId: null,
        stripeLastEventId: null,
        stripeLastEventType: null,
        stripeLastEventCreatedAt: null,
        stripeStatus: isSettledOffline ? null : 'pending',
        invoiceNumber,
        receiptUrl: null,
        receiptSentAt: null,
        failureReason: null,
        paidAt,
        refundedAt: null,
        refundReason: null,
      },
      select: paymentSelectFields,
    });

    return mapPaymentRecord(payment);
  },

  async setStripePaymentIntent(
    { rideId, stripePaymentIntentId, stripeClientSecret, stripeStatus }: SetStripePaymentIntentInput,
    db: DatabaseClient = prisma
  ) {
    const payment = await db.payment.update({
      where: { rideId },
      data: {
        stripePaymentId: stripePaymentIntentId,
        stripePaymentIntentId,
        stripeClientSecret,
        stripeStatus: stripeStatus ?? undefined,
        status: 'PENDING',
        failureReason: null,
      },
      select: paymentSelectFields,
    });

    return mapPaymentRecord(payment);
  },

  async markReceiptSent(paymentId: string, sentAt: Date, db: DatabaseClient = prisma) {
    const payment = await db.payment.update({
      where: { id: paymentId },
      data: {
        receiptSentAt: sentAt,
      },
      select: paymentSelectFields,
    });

    return mapPaymentRecord(payment);
  },

  async markRefunded(
    { rideId, refundedAt, refundReason, stripeRefundId }: MarkRefundedInput,
    db: DatabaseClient = prisma
  ) {
    const payment = await db.payment.update({
      where: { rideId },
      data: {
        status: 'REFUNDED',
        refundedAt,
        refundReason: refundReason ?? undefined,
        stripeRefundId: stripeRefundId ?? undefined,
      },
      select: paymentSelectFields,
    });

    return mapPaymentRecord(payment);
  },

  async syncStripePayment({
    rideId,
    amount,
    stripePaymentId,
    stripeEventId,
    stripeEventType,
    stripeEventCreatedAt,
    stripeStatus,
    status,
    paidAt,
    stripePaymentMethodId,
    receiptUrl,
    failureReason,
  }: StripePaymentSyncInput): Promise<StripePaymentSyncResult> {
    return prisma.$transaction(async (tx) => {
      const existingPayment = await tx.payment.findUnique({
        where: { rideId },
        select: paymentSyncStateSelect,
      });

      if (existingPayment?.stripeLastEventId === stripeEventId) {
        return {
          payment: mapPaymentRecord(existingPayment),
          applied: false,
          ignoredReason: 'duplicate_event',
        };
      }

      if (
        existingPayment?.stripeLastEventCreatedAt &&
        existingPayment.stripeLastEventCreatedAt.getTime() > stripeEventCreatedAt.getTime()
      ) {
        return {
          payment: mapPaymentRecord(existingPayment),
          applied: false,
          ignoredReason: 'stale_event',
        };
      }

      if (existingPayment && isRegressiveStatusTransition(existingPayment.status, status)) {
        return {
          payment: mapPaymentRecord(existingPayment),
          applied: false,
          ignoredReason: 'regressive_state',
        };
      }

      const invoiceNumber =
        status === 'COMPLETED' ? existingPayment?.invoiceNumber ?? buildInvoiceNumber() : existingPayment?.invoiceNumber ?? null;
      const resolvedPaidAt = status === 'COMPLETED' ? paidAt ?? stripeEventCreatedAt : null;

      const payment = existingPayment
        ? await tx.payment.update({
            where: { rideId },
            data: {
              amount,
              method: 'CARD',
              stripePaymentId,
              stripePaymentIntentId: stripePaymentId,
              stripePaymentMethodId: stripePaymentMethodId ?? existingPayment.stripePaymentMethodId ?? undefined,
              stripeLastEventId: stripeEventId,
              stripeLastEventType: stripeEventType,
              stripeLastEventCreatedAt: stripeEventCreatedAt,
              stripeStatus,
              status,
              invoiceNumber,
              receiptUrl: receiptUrl ?? existingPayment.receiptUrl ?? undefined,
              failureReason: status === 'FAILED' ? failureReason ?? existingPayment.failureReason ?? undefined : null,
              paidAt: resolvedPaidAt,
            },
            select: paymentSelectFields,
          })
        : await tx.payment.create({
            data: {
              rideId,
              amount,
              method: 'CARD',
              stripePaymentId,
              stripePaymentIntentId: stripePaymentId,
              stripePaymentMethodId: stripePaymentMethodId ?? undefined,
              stripeLastEventId: stripeEventId,
              stripeLastEventType: stripeEventType,
              stripeLastEventCreatedAt: stripeEventCreatedAt,
              stripeStatus,
              status,
              invoiceNumber,
              receiptUrl: receiptUrl ?? undefined,
              failureReason: status === 'FAILED' ? failureReason ?? undefined : null,
              paidAt: resolvedPaidAt,
            },
            select: paymentSelectFields,
          });

      return {
        payment: mapPaymentRecord(payment),
        applied: true,
      };
    });
  },
};

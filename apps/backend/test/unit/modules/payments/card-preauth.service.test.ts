import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { paymentCreate } = vi.hoisted(() => ({ paymentCreate: vi.fn() }));

vi.mock('@/config/database', () => ({
  prisma: { payment: { create: paymentCreate } },
}));

import { cardPreauthService } from '@/modules/payments/card-preauth.service';
import { stripeClientTesting } from '@/services/stripe.client';

const stripe = {
  paymentIntents: {
    retrieve: vi.fn(),
    cancel: vi.fn(),
    capture: vi.fn(),
    update: vi.fn(),
  },
};

const authorizedIntent = {
  id: 'pi_123',
  status: 'requires_capture',
  amount: 3250,
  amount_capturable: 3250,
  client_secret: 'pi_123_secret',
  metadata: { purpose: 'ride-preauth', clientId: 'client-1', organizationId: 'org-1' },
};

const fakeDb = (payment: { stripePaymentIntentId: string | null; stripeStatus: string | null } | null) => ({
  payment: {
    findUnique: vi.fn().mockResolvedValue(payment),
    update: vi.fn().mockResolvedValue({}),
  },
});

describe('cardPreauthService', () => {
  beforeEach(() => {
    stripeClientTesting.setStripeClient(stripe as never);
  });

  afterEach(() => {
    vi.clearAllMocks();
    stripeClientTesting.setStripeClient(null);
  });

  describe('assertUsableForRide', () => {
    it('accepts an authorized intent of the same client covering the fare', async () => {
      stripe.paymentIntents.retrieve.mockResolvedValue(authorizedIntent);

      await expect(cardPreauthService.assertUsableForRide('pi_123', 'client-1', 32.5)).resolves.toBe(authorizedIntent);
    });

    it("rejects another client's authorization", async () => {
      stripe.paymentIntents.retrieve.mockResolvedValue(authorizedIntent);

      await expect(cardPreauthService.assertUsableForRide('pi_123', 'client-2', 32.5)).rejects.toMatchObject({
        code: 'CARD_PREAUTH_INVALID',
      });
    });

    it('rejects a card that was not authorized', async () => {
      stripe.paymentIntents.retrieve.mockResolvedValue({ ...authorizedIntent, status: 'requires_payment_method' });

      await expect(cardPreauthService.assertUsableForRide('pi_123', 'client-1', 32.5)).rejects.toMatchObject({
        code: 'CARD_PREAUTH_NOT_AUTHORIZED',
      });
    });

    it('rejects an authorization already used for a ride', async () => {
      stripe.paymentIntents.retrieve.mockResolvedValue({
        ...authorizedIntent,
        metadata: { ...authorizedIntent.metadata, rideId: 'ride-0' },
      });

      await expect(cardPreauthService.assertUsableForRide('pi_123', 'client-1', 32.5)).rejects.toMatchObject({
        code: 'CARD_PREAUTH_ALREADY_USED',
      });
    });

    it('releases the hold and asks again when the fare grew', async () => {
      stripe.paymentIntents.retrieve.mockResolvedValue(authorizedIntent);

      await expect(cardPreauthService.assertUsableForRide('pi_123', 'client-1', 40)).rejects.toMatchObject({
        code: 'CARD_PREAUTH_PRICE_CHANGED',
      });
      expect(stripe.paymentIntents.cancel).toHaveBeenCalledWith('pi_123', { cancellation_reason: 'abandoned' });
    });
  });

  it('links the authorization to the ride', async () => {
    await cardPreauthService.attachToRide(authorizedIntent as never, { id: 'ride-abcdef' } as never);

    expect(stripe.paymentIntents.update).toHaveBeenCalledWith('pi_123', {
      description: 'Cursa taxi #ABCDEF',
      metadata: { ...authorizedIntent.metadata, rideId: 'ride-abcdef' },
    });
    expect(paymentCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rideId: 'ride-abcdef',
        amount: 32.5,
        method: 'CARD',
        status: 'PENDING',
        stripePaymentIntentId: 'pi_123',
        stripeStatus: 'requires_capture',
      }),
    });
  });

  describe('captureForCompletedRide', () => {
    it('does nothing for rides without a pre-authorization', async () => {
      const db = fakeDb(null);

      await expect(cardPreauthService.captureForCompletedRide('ride-1', 32.5, db as never)).resolves.toBe(false);
      expect(stripe.paymentIntents.capture).not.toHaveBeenCalled();
    });

    it('captures the final fare, never more than was held', async () => {
      const db = fakeDb({ stripePaymentIntentId: 'pi_123', stripeStatus: 'requires_capture' });
      stripe.paymentIntents.retrieve.mockResolvedValue(authorizedIntent);
      stripe.paymentIntents.capture.mockResolvedValue({ ...authorizedIntent, status: 'succeeded' });

      await expect(cardPreauthService.captureForCompletedRide('ride-1', 99, db as never)).resolves.toBe(true);
      expect(stripe.paymentIntents.capture).toHaveBeenCalledWith(
        'pi_123',
        { amount_to_capture: 3250 },
        { idempotencyKey: 'ride-capture:ride-1' }
      );
      expect(db.payment.update).toHaveBeenCalledWith({ where: { rideId: 'ride-1' }, data: { stripeStatus: 'succeeded' } });
    });

    it('does not capture twice when a retry finds the intent already captured', async () => {
      const db = fakeDb({ stripePaymentIntentId: 'pi_123', stripeStatus: 'requires_capture' });
      stripe.paymentIntents.retrieve.mockResolvedValue({ ...authorizedIntent, status: 'succeeded' });

      await expect(cardPreauthService.captureForCompletedRide('ride-1', 32.5, db as never)).resolves.toBe(true);
      expect(stripe.paymentIntents.capture).not.toHaveBeenCalled();
    });

    it('throws when the capture fails, so the event is retried', async () => {
      const db = fakeDb({ stripePaymentIntentId: 'pi_123', stripeStatus: 'requires_capture' });
      stripe.paymentIntents.retrieve.mockResolvedValue(authorizedIntent);
      stripe.paymentIntents.capture.mockResolvedValue({ ...authorizedIntent, status: 'requires_capture' });

      await expect(cardPreauthService.captureForCompletedRide('ride-1', 32.5, db as never)).rejects.toThrow();
      expect(db.payment.update).not.toHaveBeenCalled();
    });
  });

  it('releases the held amount when a pre-authorized ride is cancelled', async () => {
    const db = fakeDb({ stripePaymentIntentId: 'pi_123', stripeStatus: 'requires_capture' });

    await expect(cardPreauthService.releaseForCancelledRide('ride-1', db as never)).resolves.toBe(true);
    expect(stripe.paymentIntents.cancel).toHaveBeenCalledWith('pi_123', { cancellation_reason: 'abandoned' });
    expect(db.payment.update).toHaveBeenCalledWith({
      where: { rideId: 'ride-1' },
      data: expect.objectContaining({ status: 'FAILED', stripeStatus: 'canceled' }),
    });
  });
});

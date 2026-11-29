import { describe, expect, it } from 'vitest';
import { clientPriceEstimateSchema, rideCreateSchema } from '@taxi/shared';

const baseRide = {
  pickupAddress: 'Piața Unirii, Iași',
  dropoffAddress: 'Aeroportul Internațional Iași',
};

describe('rideCreateSchema', () => {
  it('accepts a ride whose optional fields were left empty in the form', () => {
    const result = rideCreateSchema.safeParse({ ...baseRide, promoCode: '', notes: '' });

    expect(result.success).toBe(true);
    expect(result.data?.promoCode).toBeUndefined();
    expect(result.data?.notes).toBeUndefined();
  });

  it('treats a whitespace-only promo code as not provided', () => {
    const result = rideCreateSchema.safeParse({ ...baseRide, promoCode: '   ' });

    expect(result.success).toBe(true);
    expect(result.data?.promoCode).toBeUndefined();
  });

  it('keeps a real promo code, trimmed', () => {
    const result = rideCreateSchema.safeParse({ ...baseRide, promoCode: ' WELCOME10 ' });

    expect(result.data?.promoCode).toBe('WELCOME10');
  });

  it('rejects a promo code that is too short with a Romanian message', () => {
    const result = rideCreateSchema.safeParse({ ...baseRide, promoCode: 'AB' });

    expect(result.success).toBe(false);
    expect(result.error?.flatten().fieldErrors.promoCode).toEqual([
      'Codul promoțional trebuie să aibă minim 3 caractere.',
    ]);
  });
});

describe('clientPriceEstimateSchema', () => {
  it('accepts an empty promo code', () => {
    const result = clientPriceEstimateSchema.safeParse({ ...baseRide, promoCode: '' });

    expect(result.success).toBe(true);
    expect(result.data?.promoCode).toBeUndefined();
  });
});

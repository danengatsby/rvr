import { describe, expect, it } from 'vitest';
import type { PublicRideTrackingState } from '@taxi/shared';
import { estimateMinutesAway, formatDistance, getRideStatusLabel, isRideActive, toTelUrl } from '@/lib/format';

describe('client ride wording', () => {
  it('tells the client the driver is waiting once they reported arriving', () => {
    expect(getRideStatusLabel({ status: 'DRIVER_ON_WAY' })).toBe('Șoferul vine spre tine');
    expect(getRideStatusLabel({ status: 'DRIVER_ON_WAY', arrivedAt: '2026-11-29T12:00:00.000Z' })).toBe('Șoferul te așteaptă');
    expect(getRideStatusLabel({ status: 'PENDING' })).toBe('Căutăm un șofer');
  });

  it('treats only unfinished rides as active', () => {
    expect(isRideActive({ status: 'IN_PROGRESS' })).toBe(true);
    expect(isRideActive({ status: 'COMPLETED' })).toBe(false);
    expect(isRideActive({ status: 'CANCELLED' })).toBe(false);
  });

  it('formats distance and phone links the Romanian way', () => {
    expect(formatDistance(4.1)).toBe('4,1 km');
    expect(toTelUrl('+40 722 000 111')).toBe('tel:+40722000111');
  });
});

describe('estimateMinutesAway', () => {
  const state = (overrides: Partial<PublicRideTrackingState['ride']>, lastLocation?: PublicRideTrackingState['lastLocation']) =>
    ({
      token: 't',
      expiresAt: '',
      ride: {
        id: 'r',
        pickupAddress: 'A',
        dropoffAddress: 'B',
        pickupLat: 47.17,
        pickupLng: 27.57,
        dropoffLat: 47.2,
        dropoffLng: 27.6,
        distanceKm: 5,
        durationMin: 10,
        price: 20,
        status: 'DRIVER_ON_WAY',
        createdAt: '',
        ...overrides,
      },
      lastLocation,
    }) as PublicRideTrackingState;

  it('is unknown without a driver position', () => {
    expect(estimateMinutesAway(state({}))).toBeUndefined();
  });

  it('never promises less than a minute', () => {
    expect(estimateMinutesAway(state({}, { lat: 47.17, lng: 27.57, recordedAt: '' }))).toBe(1);
  });

  it('measures to the destination once the ride started', () => {
    const toPickup = estimateMinutesAway(state({}, { lat: 47.2, lng: 27.6, recordedAt: '' }));
    const toDropoff = estimateMinutesAway(state({ status: 'IN_PROGRESS' }, { lat: 47.2, lng: 27.6, recordedAt: '' }));

    expect(toPickup).toBeGreaterThan(1);
    expect(toDropoff).toBe(1);
  });
});

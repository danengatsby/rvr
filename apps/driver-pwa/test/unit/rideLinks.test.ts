import { describe, expect, it } from 'vitest';
import type { RideRecord } from '@taxi/shared';
import { buildGoogleMapsUrl, buildPhoneUrl, buildWazeUrl, getNavigationTarget } from '@/features/ride/rideLinks';

const baseRide = {
  id: 'ride-1',
  pickupAddress: 'Piața Unirii, Iași',
  dropoffAddress: 'Aeroportul Internațional Iași',
  pickupLat: 47.1653,
  pickupLng: 27.5806,
  dropoffLat: 47.1785,
  dropoffLng: 27.6206,
  distanceKm: 6.2,
  durationMin: 14,
  price: 32,
  status: 'DRIVER_ON_WAY',
  createdAt: '2026-11-29T12:00:00.000Z',
} satisfies RideRecord;

describe('getNavigationTarget', () => {
  it('navigates to the client before pickup', () => {
    expect(getNavigationTarget(baseRide)).toMatchObject({ label: 'client', lat: 47.1653, lng: 27.5806 });
  });

  it('navigates to the destination once the ride started', () => {
    expect(getNavigationTarget({ ...baseRide, status: 'IN_PROGRESS' })).toMatchObject({
      label: 'destinație',
      address: 'Aeroportul Internațional Iași',
    });
  });
});

describe('navigation links', () => {
  it('uses coordinates when the ride has them', () => {
    const target = getNavigationTarget(baseRide);

    expect(buildGoogleMapsUrl(target)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=47.1653%2C27.5806&travelmode=driving'
    );
    expect(buildWazeUrl(target)).toBe('https://waze.com/ul?ll=47.1653%2C27.5806&navigate=yes');
  });

  it('falls back to the encoded address without coordinates', () => {
    const target = getNavigationTarget({ ...baseRide, pickupLat: undefined, pickupLng: undefined });

    expect(buildGoogleMapsUrl(target)).toContain(`destination=${encodeURIComponent('Piața Unirii, Iași')}`);
    expect(buildWazeUrl(target)).toBe(`https://waze.com/ul?q=${encodeURIComponent('Piața Unirii, Iași')}&navigate=yes`);
  });
});

describe('buildPhoneUrl', () => {
  it('keeps only digits and a leading plus', () => {
    expect(buildPhoneUrl('+40 712 345 678')).toBe('tel:+40712345678');
    expect(buildPhoneUrl('0712-345-678')).toBe('tel:0712345678');
  });
});

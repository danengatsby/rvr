import { describe, expect, it } from 'vitest';
import { isPointInsidePolygon } from '@/modules/rides/domain/services/tariff-zone-polygon.domain-service';

describe('isPointInsidePolygon', () => {
  const polygon = [
    { lat: 47.15, lng: 27.57 },
    { lat: 47.15, lng: 27.61 },
    { lat: 47.18, lng: 27.61 },
    { lat: 47.18, lng: 27.57 },
  ];

  it('returns true for points inside the polygon', () => {
    expect(isPointInsidePolygon({ lat: 47.16, lng: 27.59 }, polygon)).toBe(true);
  });

  it('returns false for points outside the polygon', () => {
    expect(isPointInsidePolygon({ lat: 47.2, lng: 27.64 }, polygon)).toBe(false);
  });
});

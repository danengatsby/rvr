import { describe, expect, it } from 'vitest';
import { estimateRoute, getDefaultMapViewport, getIasiMapBounds } from '@/services/maps';

describe('maps service', () => {
  it('returns the default Iasi viewport', () => {
    expect(getDefaultMapViewport()).toEqual({
      center: { lat: 47.1585, lng: 27.6014 },
      zoom: 13,
    });
  });

  it('returns Iasi map bounds for the live map', () => {
    expect(getIasiMapBounds()).toEqual([
      [47.1085, 27.5014],
      [47.2085, 27.7014],
    ]);
  });

  it('estimates route metrics with the frontend pricing formula', () => {
    expect(estimateRoute(12.345)).toEqual({
      etaMin: 30,
      suggestedFare: 67.26,
    });
  });
});

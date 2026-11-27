import { describe, expect, it } from 'vitest';
import { Coordinates } from '@/modules/rides/domain/value-objects/coordinates.vo';

describe('Coordinates', () => {
  it('creates valid coordinates and computes distance', () => {
    const bucharest = Coordinates.create(44.4268, 26.1025);
    const airport = Coordinates.create(44.5711, 26.085);

    expect(bucharest.ok).toBe(true);
    expect(airport.ok).toBe(true);

    if (!bucharest.ok || !airport.ok) {
      throw new Error('Expected coordinates to be valid');
    }

    expect(bucharest.value.distanceTo(airport.value)).toBeGreaterThan(10);
  });

  it('rejects invalid latitude', () => {
    const result = Coordinates.create(144.4268, 26.1025);

    expect(result.ok).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { Money } from '@/modules/rides/domain/value-objects/money.vo';

describe('Money', () => {
  it('creates positive monetary values', () => {
    const result = Money.create(42.5);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      throw new Error('Expected money creation to succeed');
    }

    expect(result.value.amount).toBe(42.5);
  });

  it('rejects negative values', () => {
    const result = Money.create(-1);

    expect(result.ok).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { normalizePhoneNumber } from '@taxi/shared';

describe('normalizePhoneNumber', () => {
  it.each([
    ['0712 345 678', '+40712345678'],
    ['+40 712-345-678', '+40712345678'],
    ['0040712345678', '+40712345678'],
    ['40712345678', '+40712345678'],
    ['(0712) 345.678', '+40712345678'],
  ])('maps the Romanian number %s to %s', (input, expected) => {
    expect(normalizePhoneNumber(input)).toBe(expected);
  });

  it('keeps foreign numbers in international form', () => {
    expect(normalizePhoneNumber('0049 151 2345 6789')).toBe('+4915123456789');
    expect(normalizePhoneNumber('+44 20 7946 0958')).toBe('+442079460958');
  });
});

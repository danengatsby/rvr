import { describe, expect, it } from 'vitest';
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
  hashSensitiveValue,
  isMaskedSensitiveValue,
  maskSensitiveValue,
} from '@/shared/security/sensitive-data';

describe('sensitive-data helpers', () => {
  it('encrypts and decrypts sensitive values symmetrically', () => {
    const encryptedValue = encryptSensitiveValue('1870101123456');

    expect(encryptedValue).toEqual(expect.stringMatching(/^enc-v1:/));
    expect(decryptSensitiveValue(encryptedValue)).toBe('1870101123456');
  });

  it('masks values and detects masked placeholders', () => {
    expect(maskSensitiveValue('1870101123456')).toBe('*********3456');
    expect(isMaskedSensitiveValue('*********3456')).toBe(true);
    expect(isMaskedSensitiveValue('1870101123456')).toBe(false);
  });

  it('produces deterministic hashes for the same cleartext value', () => {
    expect(hashSensitiveValue('1870101123456')).toBe(hashSensitiveValue('1870101123456'));
    expect(hashSensitiveValue('1870101123456')).not.toBe(hashSensitiveValue('2870101123456'));
  });
});

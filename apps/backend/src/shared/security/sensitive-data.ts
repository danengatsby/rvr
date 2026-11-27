import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { env } from '@/config/env';

const ENCRYPTION_VERSION = 'enc-v1';
const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const ENCRYPTION_KEY = createHash('sha256').update(env.SENSITIVE_DATA_KEY).digest();
const LOOKUP_HASH_KEY = createHash('sha256').update(`${env.SENSITIVE_DATA_KEY}:cnp-lookup:v1`).digest();

const normalizeValue = (value?: string | null) => {
  const trimmedValue = value?.trim();
  return trimmedValue ? trimmedValue : undefined;
};

export const encryptSensitiveValue = (value?: string | null) => {
  const normalizedValue = normalizeValue(value);

  if (!normalizedValue) {
    return undefined;
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv(ENCRYPTION_ALGORITHM, ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(normalizedValue, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    iv.toString('base64url'),
    authTag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
};

export const decryptSensitiveValue = (value?: string | null) => {
  const normalizedValue = normalizeValue(value);

  if (!normalizedValue) {
    return undefined;
  }

  if (!normalizedValue.startsWith(`${ENCRYPTION_VERSION}:`)) {
    return normalizedValue;
  }

  const [, ivBase64Url, authTagBase64Url, encryptedBase64Url] = normalizedValue.split(':');

  if (!ivBase64Url || !authTagBase64Url || !encryptedBase64Url) {
    return undefined;
  }

  try {
    const decipher = createDecipheriv(
      ENCRYPTION_ALGORITHM,
      ENCRYPTION_KEY,
      Buffer.from(ivBase64Url, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(authTagBase64Url, 'base64url'));

    return Buffer.concat([
      decipher.update(Buffer.from(encryptedBase64Url, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return undefined;
  }
};

export const hashSensitiveValue = (value?: string | null) => {
  const normalizedValue = normalizeValue(value);
  return normalizedValue
    ? createHmac('sha256', LOOKUP_HASH_KEY).update(normalizedValue).digest('hex')
    : undefined;
};

export const maskSensitiveValue = (value?: string | null) => {
  const normalizedValue = normalizeValue(value);

  if (!normalizedValue) {
    return '';
  }

  if (normalizedValue.length <= 4) {
    return '*'.repeat(normalizedValue.length);
  }

  return `${'*'.repeat(normalizedValue.length - 4)}${normalizedValue.slice(-4)}`;
};

export const isMaskedSensitiveValue = (value?: string | null) => Boolean(value?.includes('*'));

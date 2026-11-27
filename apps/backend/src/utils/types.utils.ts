import { z } from 'zod';

/**
 * Type-safe record conversion utilities
 * Replace unsafe `Record<string, unknown>` patterns with proper validation
 */

/**
 * Type guard: Check if value is a plain object (Record)
 */
export const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

/**
 * Safe object conversion with schema validation
 * Throws ZodError if validation fails
 */
export const toValidatedRecord = <T extends z.ZodTypeAny>(
  value: unknown,
  schema: T
): z.infer<T> => {
  if (!isRecord(value)) {
    throw new Error('Value is not a valid object');
  }
  return schema.parse(value);
};

/**
 * Safe object conversion with schema validation (non-throwing)
 * Returns result discriminator
 */
export const tryValidatedRecord = <T extends z.ZodTypeAny>(
  value: unknown,
  schema: T
):
  | { ok: true; data: z.infer<T> }
  | { ok: false; error: string[] } => {
  if (!isRecord(value)) {
    return { ok: false, error: ['Value is not a valid object'] };
  }

  const result = schema.safeParse(value);
  if (result.success) {
    return { ok: true, data: result.data };
  }

  const errors = result.error.flatten().formErrors;
  return { ok: false, error: errors };
};

/**
 * Safe record property extraction with type narrowing
 */
export const getRecordProperty = <T = unknown>(
  record: Record<string, unknown>,
  key: string,
  fallback?: T
): T | undefined => {
  const value = record[key];
  return value !== undefined ? (value as T) : fallback;
};

/**
 * Safe string extraction from record
 */
export const getRecordString = (
  record: Record<string, unknown>,
  key: string,
  fallback = ''
): string => {
  const value = record[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
};

/**
 * Safe number extraction from record
 */
export const getRecordNumber = (
  record: Record<string, unknown>,
  key: string,
  fallback = 0
): number => {
  const value = record[key];
  return typeof value === 'number' && !isNaN(value) ? value : fallback;
};

/**
 * Safe boolean extraction from record
 */
export const getRecordBoolean = (
  record: Record<string, unknown>,
  key: string,
  fallback = false
): boolean => {
  const value = record[key];
  return typeof value === 'boolean' ? value : fallback;
};

/**
 * Safe array extraction from record
 */
export const getRecordArray = <T = unknown>(
  record: Record<string, unknown>,
  key: string,
  fallback: T[] = []
): T[] => {
  const value = record[key];
  return Array.isArray(value) ? (value as T[]) : fallback;
};

/**
 * Safe nested record extraction
 */
export const getNestedRecord = (
  record: Record<string, unknown>,
  key: string,
  fallback: Record<string, unknown> = {}
): Record<string, unknown> => {
  const value = record[key];
  return isRecord(value) ? value : fallback;
};

/**
 * Omit specific keys from a record (type-safe)
 */
export const omitRecordKeys = <K extends string>(
  record: Record<string, unknown>,
  keys: K[]
): Record<Exclude<string, K>, unknown> => {
  const keysSet = new Set(keys);
  return Object.fromEntries(
    Object.entries(record).filter(([k]) => !keysSet.has(k as K))
  ) as Record<Exclude<string, K>, unknown>;
};

/**
 * Pick specific keys from a record (type-safe)
 */
export const pickRecordKeys = <K extends string>(
  record: Record<string, unknown>,
  keys: K[]
): Record<K, unknown> => {
  const keysSet = new Set(keys);
  return Object.fromEntries(
    Object.entries(record).filter(([k]) => keysSet.has(k as K))
  ) as Record<K, unknown>;
};

/**
 * Flatten nested record to single level (for logging)
 */
export const flattenRecord = (
  record: Record<string, unknown>,
  prefix = '',
  maxDepth = 2,
  currentDepth = 0
): Record<string, unknown> => {
  if (currentDepth >= maxDepth) {
    return {};
  }

  const flattened: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(record)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;

    if (isRecord(value) && currentDepth < maxDepth - 1) {
      Object.assign(
        flattened,
        flattenRecord(value, fullKey, maxDepth, currentDepth + 1)
      );
    } else if (!Array.isArray(value)) {
      flattened[fullKey] = value;
    }
  }

  return flattened;
};

/**
 * Sanitize record for logging (remove sensitive fields)
 */
export const sanitizeRecordForLogging = (
  record: Record<string, unknown>,
  sensitiveKeys: string[] = ['password', 'token', 'apiKey', 'secret', 'apiSecret']
): Record<string, unknown> => {
  const sanitized: Record<string, unknown> = {};
  const sensitiveKeysSet = new Set(sensitiveKeys.map((k) => k.toLowerCase()));

  for (const [key, value] of Object.entries(record)) {
    if (sensitiveKeysSet.has(key.toLowerCase())) {
      sanitized[key] = '***REDACTED***';
    } else if (isRecord(value)) {
      sanitized[key] = sanitizeRecordForLogging(value, sensitiveKeys);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
};

/**
 * Merge multiple records (last one wins on conflicts)
 */
export const mergeRecords = (
  ...records: Record<string, unknown>[]
): Record<string, unknown> => {
  return Object.assign({}, ...records);
};

/**
 * Deep clone a record (safe serialization)
 */
export const cloneRecord = (record: Record<string, unknown>): Record<string, unknown> => {
  try {
    return JSON.parse(JSON.stringify(record)) as Record<string, unknown>;
  } catch {
    // If serialization fails, return empty object
    return {};
  }
};

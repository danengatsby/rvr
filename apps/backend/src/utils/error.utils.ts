import { DomainError } from '@/shared/domain/domain.error';
import { logger } from '@/utils/logger';

/**
 * Type guard to identify DomainError instances
 */
export const isDomainError = (error: unknown): error is DomainError => {
  return error instanceof DomainError;
};

/**
 * Type guard to identify standard Error instances
 */
export const isError = (error: unknown): error is Error => {
  return error instanceof Error;
};

/**
 * Safe error message extraction with fallback
 */
export const getErrorMessage = (error: unknown, fallback = 'Unknown error'): string => {
  if (isDomainError(error)) {
    return error.message;
  }
  if (isError(error)) {
    return error.message || fallback;
  }
  if (typeof error === 'string') {
    return error;
  }
  return fallback;
};

/**
 * Safe error code extraction (for logging and tracking)
 */
export const getErrorCode = (error: unknown, fallback = 'INTERNAL_ERROR'): string => {
  if (isDomainError(error)) {
    return error.code;
  }
  return fallback;
};

/**
 * Safe HTTP status code extraction
 */
export const getErrorStatusCode = (error: unknown, fallback = 500): number => {
  if (isDomainError(error)) {
    return error.statusCode;
  }
  return fallback;
};

/**
 * Type discriminated error handler for async operations
 * Usage: const [error, result] = await errorHandler(() => someAsyncFn())
 */
export const errorHandler = async <T,>(
  fn: () => Promise<T>
): Promise<[null, T] | [DomainError | Error, null]> => {
  try {
    const result = await fn();
    return [null, result];
  } catch (error) {
    if (isDomainError(error)) {
      return [error, null];
    }
    if (isError(error)) {
      return [error, null];
    }
    // Wrap unknown errors
    const unknownError = new Error(`Unknown error: ${JSON.stringify(error)}`);
    return [unknownError, null];
  }
};

/**
 * Safe error context builder for logging
 */
export const buildErrorContext = (
  error: unknown,
  additionalContext?: Record<string, unknown>
): Record<string, unknown> => {
  const baseContext = {
    message: getErrorMessage(error),
    code: getErrorCode(error),
    statusCode: getErrorStatusCode(error),
  };

  if (isError(error) && error.stack) {
    Object.assign(baseContext, { stack: error.stack });
  }

  return { ...baseContext, ...additionalContext };
};

/**
 * Log error with proper context and return typed error
 */
export const logAndThrowError = (
  error: unknown,
  context?: Record<string, unknown>
): never => {
  const errorContext = buildErrorContext(error, context);
  logger.error('Operation failed', errorContext);

  if (isDomainError(error)) {
    throw error;
  }
  if (isError(error)) {
    throw error;
  }

  throw new Error(getErrorMessage(error));
};

/**
 * Discriminated union type for async results
 */
export type AsyncResult<T> = 
  | { ok: true; data: T }
  | { ok: false; error: DomainError | Error };

/**
 * Helper to create success result
 */
export const ok = <T,>(data: T): AsyncResult<T> => ({
  ok: true,
  data,
});

/**
 * Helper to create error result
 */
export const err = (error: DomainError | Error): AsyncResult<never> => ({
  ok: false,
  error,
});

/**
 * Execute function with result discriminator pattern
 */
export const executeWithResult = async <T,>(
  fn: () => Promise<T>
): Promise<AsyncResult<T>> => {
  try {
    const data = await fn();
    return ok(data);
  } catch (error) {
    if (isDomainError(error) || isError(error)) {
      return err(error);
    }
    return err(new Error(`Unknown error: ${JSON.stringify(error)}`));
  }
};

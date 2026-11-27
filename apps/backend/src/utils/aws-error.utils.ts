/**
 * AWS SDK Error utilities
 * Type-safe error handling for AWS operations
 */

export interface AwsErrorMetadata {
  httpStatusCode?: number;
  requestId?: string;
}

export interface AwsError extends Error {
  $metadata?: AwsErrorMetadata;
  Code?: string;
}

/**
 * Type guard to check if error is an AWS error
 */
export const isAwsError = (error: unknown): error is AwsError => {
  return (
    error instanceof Error &&
    typeof error === 'object' &&
    error !== null &&
    ('$metadata' in error || 'Code' in error)
  );
};

/**
 * Get HTTP status code from AWS error
 */
export const getAwsErrorStatusCode = (error: unknown, fallback = 500): number => {
  if (isAwsError(error)) {
    return error.$metadata?.httpStatusCode ?? fallback;
  }
  return fallback;
};

/**
 * Get error code from AWS error
 */
export const getAwsErrorCode = (error: unknown, fallback = 'UNKNOWN_AWS_ERROR'): string => {
  if (isAwsError(error)) {
    if (error.Code) {
      return error.Code;
    }
    if (error.name && error.name.length > 0) {
      return error.name;
    }
  }
  return fallback;
};

/**
 * Check if AWS error is a specific type
 */
export const isAwsErrorCode = (error: unknown, code: string): boolean => {
  const errorCode = getAwsErrorCode(error);
  return errorCode === code || errorCode.includes(code);
};

/**
 * Safe AWS error handler
 */
export const handleAwsError = (
  error: unknown,
  context?: Record<string, unknown>
): {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
} => {
  const statusCode = getAwsErrorStatusCode(error);
  const code = getAwsErrorCode(error);
  const message = error instanceof Error ? error.message : String(error);

  return {
    statusCode,
    code,
    message,
    details: context ? { ...context, errorMetadata: isAwsError(error) ? error.$metadata : undefined } : undefined,
  };
};

/**
 * Common AWS error conditions
 */
export const AwsErrorConditions = {
  isNotFound: (error: unknown): boolean => 
    isAwsErrorCode(error, 'NotFound') || 
    isAwsErrorCode(error, 'NoSuchBucket') ||
    getAwsErrorStatusCode(error) === 404,
  
  isAccessDenied: (error: unknown): boolean =>
    isAwsErrorCode(error, 'AccessDenied') ||
    isAwsErrorCode(error, 'Forbidden') ||
    getAwsErrorStatusCode(error) === 403,
  
  isServiceUnavailable: (error: unknown): boolean =>
    isAwsErrorCode(error, 'ServiceUnavailable') ||
    isAwsErrorCode(error, 'RequestLimitExceeded') ||
    getAwsErrorStatusCode(error) === 503,
  
  isInvalidParameter: (error: unknown): boolean =>
    isAwsErrorCode(error, 'ValidationException') ||
    isAwsErrorCode(error, 'InvalidParameterException') ||
    getAwsErrorStatusCode(error) === 400,
};

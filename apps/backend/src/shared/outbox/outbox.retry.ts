export type OutboxRetryConfig = {
  baseDelayMs: number;
  maxDelayMs: number;
};

export const calculateOutboxRetryDelayMs = (attempt: number, config: OutboxRetryConfig) => {
  const normalizedAttempt = Math.max(1, attempt);
  const exponentialDelay = config.baseDelayMs * 2 ** (normalizedAttempt - 1);

  return Math.min(config.maxDelayMs, exponentialDelay);
};

export const calculateOutboxNextAttemptAt = (attempt: number, now: Date, config: OutboxRetryConfig) =>
  new Date(now.getTime() + calculateOutboxRetryDelayMs(attempt, config));

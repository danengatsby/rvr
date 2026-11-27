import { describe, expect, it } from 'vitest';
import { calculateOutboxNextAttemptAt, calculateOutboxRetryDelayMs } from '@/shared/outbox/outbox.retry';

describe('outbox retry backoff', () => {
  it('doubles the retry delay until it reaches the configured cap', () => {
    expect(calculateOutboxRetryDelayMs(1, { baseDelayMs: 100, maxDelayMs: 1_000 })).toBe(100);
    expect(calculateOutboxRetryDelayMs(2, { baseDelayMs: 100, maxDelayMs: 1_000 })).toBe(200);
    expect(calculateOutboxRetryDelayMs(3, { baseDelayMs: 100, maxDelayMs: 1_000 })).toBe(400);
    expect(calculateOutboxRetryDelayMs(10, { baseDelayMs: 100, maxDelayMs: 1_000 })).toBe(1_000);
  });

  it('builds the next retry timestamp from the computed delay', () => {
    const now = new Date('2026-03-21T10:00:00.000Z');
    const nextAttemptAt = calculateOutboxNextAttemptAt(3, now, { baseDelayMs: 250, maxDelayMs: 5_000 });

    expect(nextAttemptAt.toISOString()).toBe('2026-03-21T10:00:01.000Z');
  });
});

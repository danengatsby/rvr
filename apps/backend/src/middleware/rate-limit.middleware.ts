import type { Request } from 'express';
import rateLimit, { type Options } from 'express-rate-limit';
import { env } from '@/config/env';
import { createRedisRateLimitStore } from '@/middleware/redis-rate-limit.store';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

const rateLimitedResponse = {
  code: 'RATE_LIMITED',
  message: 'Prea multe cereri. Încearcă din nou peste câteva minute.',
};

let limiterSequence = 0;

const createLimiter = (options: Partial<Options>) => {
  const windowMs = typeof options.windowMs === 'number' ? options.windowMs : env.RATE_LIMIT_WINDOW_MS;
  const store = env.NODE_ENV === 'test' ? undefined : createRedisRateLimitStore(`taxi:ratelimit:${limiterSequence++}`, windowMs);

  return rateLimit({
    store,
    passOnStoreError: false,
    standardHeaders: true,
    legacyHeaders: false,
    message: rateLimitedResponse,
    ...options,
  });
};

const isUnthrottledPath = (request: Request) =>
  request.path === '/health' ||
  request.path.startsWith('/health/') ||
  request.path === '/metrics' ||
  request.path === '/api/payments/webhook';

const normalizedEmailKey = (request: Request) => {
  const email: unknown = request.body?.email;

  return typeof email === 'string' && email.trim() ? `email:${email.trim().toLowerCase()}` : `ip:${request.ip}`;
};

/** Baseline limit for the whole API, per client IP. */
export const apiRateLimiter = createLimiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  skip: (request) => request.method === 'OPTIONS' || isUnthrottledPath(request),
});

/** Failed staff logins per client IP. Successful logins are not counted. */
export const loginIpRateLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 20,
  skipSuccessfulRequests: true,
});

/** Failed logins per target account, so a password cannot be sprayed from many IPs. */
export const loginAccountRateLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: normalizedEmailKey,
});

/** Self-service organization sign-ups per client IP. */
export const registrationRateLimiter = createLimiter({
  windowMs: ONE_HOUR_MS,
  limit: 5,
});

/** OTP SMS sends per client IP (each one costs money and can be abused for SMS pumping). */
export const otpSendRateLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
});

/** Failed OTP verifications per client IP, across all phone numbers. */
export const otpVerifyRateLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 30,
  skipSuccessfulRequests: true,
});

/** Address search calls a paid Google API on every keystroke batch. */
export const placesRateLimiter = createLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 300,
});

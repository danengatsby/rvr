import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const projectRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const envFile = resolve(projectRoot, '.env');
const runtimeNodeEnv = process.env.NODE_ENV ?? 'development';
const isProductionRuntime = runtimeNodeEnv === 'production';

if (!isProductionRuntime && existsSync(envFile)) {
  loadEnvFile(envFile);
}

const isTestRuntime = runtimeNodeEnv === 'test';

const looksLikePlaceholderSecret = (value: string) => {
  const normalizedValue = value.trim().toLowerCase();

  return (
    normalizedValue.startsWith('replace-with-') ||
    normalizedValue.startsWith('your-') ||
    normalizedValue.includes('changeme') ||
    normalizedValue.includes('example') ||
    normalizedValue.includes('placeholder')
  );
};

const buildRequiredSecretSchema = (envKey: string, minimumLength: number, testDefaultValue: string) => {
  const missingSecretMessage = isProductionRuntime
    ? `${envKey} is required in production. Inject it via runtime environment variables or a secret store.`
    : `${envKey} is required.`;
  const schema = z.preprocess(
    (value) => {
      if (typeof value === 'string' && value.trim().length === 0) {
        return undefined;
      }

      return value;
    },
    z
      .string({
        required_error: missingSecretMessage,
      })
      .min(minimumLength, `${envKey} must be at least ${minimumLength} characters long.`)
      .refine(
        (value) => !looksLikePlaceholderSecret(value),
        `${envKey} must be an explicit secret, not a placeholder value.`
      )
  );

  if (isTestRuntime) {
    return schema.default(testDefaultValue);
  }

  return schema;
};

const stripeSaasPriceCatalogSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') {
      return value;
    }

    const trimmedValue = value.trim();

    if (!trimmedValue) {
      return undefined;
    }

    try {
      return JSON.parse(trimmedValue);
    } catch {
      return value;
    }
  },
  z
    .record(
      z.enum(['BASIC', 'PRO', 'ENTERPRISE']),
      z.record(
        z.enum(['MONTHLY', 'ANNUAL']),
        z.object({
          basePriceId: z.string().trim().min(1),
          seatPriceId: z.string().trim().min(1),
        })
      )
    )
    .optional()
);

const envSchema = z.object({
  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/taxi_db'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: buildRequiredSecretSchema(
    'JWT_SECRET',
    64,
    'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  ),
  JWT_EXPIRES_IN: z.string().default('15m'),
  CLIENT_JWT_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/).default('15m'),
  CLIENT_REFRESH_TOKEN_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/).default('30d'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/).default('7d'),
  CLIENT_OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  CLIENT_OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
  CLIENT_OTP_VERIFY_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  CLIENT_OTP_VERIFY_BLOCK_SECONDS: z.coerce.number().int().positive().default(300),
  SENSITIVE_DATA_KEY: buildRequiredSecretSchema(
    'SENSITIVE_DATA_KEY',
    32,
    'test-sensitive-data-key-with-at-least-32-characters'
  ),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  MAPS_ALLOW_SYNTHETIC_FALLBACK: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  MAPS_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // Public key for Stripe.js in the client app; served at runtime by GET /api/client/config.
  STRIPE_PUBLISHABLE_KEY: z.string().optional(),
  // Hold the fare on the client's card when ordering and capture it when the ride ends.
  // Keep off until tested end to end with Stripe test keys.
  STRIPE_CARD_PREAUTH_ENABLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .default('false')
  ),
  STRIPE_SAAS_PRICE_CATALOG: stripeSaasPriceCatalogSchema,
  SENDGRID_API_KEY: z.string().optional(),
  SENDGRID_FROM_EMAIL: z.string().email().optional(),
  SENDGRID_FROM_NAME: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_PHONE_NUMBER: z.string().optional(),
  SMARTBILL_USERNAME: z.string().optional(),
  SMARTBILL_TOKEN: z.string().optional(),
  SMARTBILL_CIF: z.string().optional(),
  SMARTBILL_SERIES: z.string().default('TAXI'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_S3_BUCKET: z.string().default('taxi-app-files'),
  AWS_REGION: z.string().default('eu-central-1'),
  AWS_S3_ENDPOINT: z.string().optional(),
  AWS_S3_FORCE_PATH_STYLE: z.string().default('false').transform((value) => value === 'true'),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  SENTRY_DSN: z.string().optional(),
  SENTRY_ENVIRONMENT: z.string().default(runtimeNodeEnv),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
  METRICS_ENABLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  METRICS_TOKEN: z.string().optional(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  // Interface the HTTP server binds to. Use 127.0.0.1 when a local reverse proxy (nginx) fronts the API.
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  // Express "trust proxy" setting. Without it every request behind nginx appears to come from 127.0.0.1,
  // so per-IP rate limits and audit IPs collapse onto a single address.
  TRUST_PROXY: z
    .string()
    .trim()
    .min(1)
    .default('loopback')
    .transform((value): boolean | number | string => {
      if (value === 'true') {
        return true;
      }

      if (value === 'false') {
        return false;
      }

      return /^\d+$/.test(value) ? Number(value) : value;
    }),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  WEB_APP_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DEFAULT_TENANT_SLUG: z.string().trim().min(1).default('default'),
  FEATURE_MULTI_TENANT: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  FEATURE_SMARTBILL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().positive().default(50),
  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(1000),
  OUTBOX_CLAIM_TTL_MS: z.coerce.number().int().positive().default(30000),
  OUTBOX_RETRY_BASE_DELAY_MS: z.coerce.number().int().positive().default(1000),
  OUTBOX_RETRY_MAX_DELAY_MS: z.coerce.number().int().positive().default(60000),
  DRIVER_RIDE_OFFER_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  DRIVER_RIDE_OFFER_STATE_TTL_SECONDS: z.coerce.number().int().positive().default(21600),
  WEB_PUSH_SUBJECT: z.string().optional(),
  WEB_PUSH_VAPID_PUBLIC_KEY: z.string().optional(),
  WEB_PUSH_VAPID_PRIVATE_KEY: z.string().optional(),
  DEMO_ADMIN_LOGIN_ENABLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  DEMO_ADMIN_EMAIL: z.string().email().default('admin@taxi.local'),
  DEMO_SUPER_ADMIN_LOGIN_ENABLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  DEMO_SUPER_ADMIN_EMAIL: z.string().email().default('superadmin@taxi.local'),
  DEMO_DRIVER_LOGIN_ENABLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional()
  ),
  DEMO_DRIVER_EMAIL: z.string().email().default('mihai@taxi.local'),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  SEED_SUPER_ADMIN_PASSWORD: z.string().optional(),
  SEED_DISPATCHER_PASSWORD: z.string().optional(),
  SEED_DRIVER_PASSWORD: z.string().optional(),
});

const parsedEnv = envSchema.parse(process.env);
const metricsEnabled = parsedEnv.METRICS_ENABLED ?? parsedEnv.NODE_ENV !== 'production';

if (parsedEnv.NODE_ENV === 'production' && metricsEnabled && !parsedEnv.METRICS_TOKEN?.trim()) {
  throw new Error('METRICS_TOKEN is required when METRICS_ENABLED=true in production.');
}

const resolvedEnv = {
  ...parsedEnv,
  DEMO_ADMIN_LOGIN_ENABLED:
    parsedEnv.NODE_ENV === 'production' ? false : (parsedEnv.DEMO_ADMIN_LOGIN_ENABLED ?? false),
  DEMO_SUPER_ADMIN_LOGIN_ENABLED:
    parsedEnv.NODE_ENV === 'production' ? false : (parsedEnv.DEMO_SUPER_ADMIN_LOGIN_ENABLED ?? false),
  DEMO_DRIVER_LOGIN_ENABLED:
    parsedEnv.NODE_ENV === 'production' ? false : (parsedEnv.DEMO_DRIVER_LOGIN_ENABLED ?? false),
  FEATURE_MULTI_TENANT: parsedEnv.FEATURE_MULTI_TENANT ?? false,
  FEATURE_SMARTBILL: parsedEnv.FEATURE_SMARTBILL ?? false,
  METRICS_ENABLED: metricsEnabled,
  MAPS_ALLOW_SYNTHETIC_FALLBACK:
    parsedEnv.MAPS_ALLOW_SYNTHETIC_FALLBACK ?? parsedEnv.NODE_ENV !== 'production',
};

for (const [key, value] of Object.entries(resolvedEnv)) {
  if (
    process.env[key] === undefined &&
    value !== undefined &&
    (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
  ) {
    process.env[key] = String(value);
  }
}

export const env = resolvedEnv;

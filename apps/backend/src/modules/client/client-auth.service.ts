import { normalizePhoneNumber } from '@taxi/shared';
import { randomInt } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { env } from '@/config/env';
import { getRedis } from '@/config/redis';
import { getRequestContext } from '@/shared/request-context';
import { ConflictError, DomainError } from '@/shared/domain/domain.error';
import { notificationsService } from '@/services/notifications.service';
import { clientRefreshTokenStore } from '@/modules/client/client-refresh-token.store';

export type ClientAccessTokenPayload = {
  id: string;
  phone: string;
  name?: string;
  email?: string;
  organizationId: string;
  type: 'client';
};

type PersistedOtpState = {
  code: string;
  phone: string;
  organizationId: string;
  sentAt: string;
};

type ClientAuthRedisClient = {
  status?: string;
  connect?: () => Promise<unknown>;
  ttl: (key: string) => Promise<number>;
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, mode: 'EX', durationSeconds: number) => Promise<unknown>;
  del: (...keys: string[]) => Promise<number>;
  incr: (key: string) => Promise<number>;
  expire: (key: string, durationSeconds: number) => Promise<number>;
};

type ClientAuthRecord = {
  id: string;
  phone: string;
  name: string | null;
  email: string | null;
};

type ClientAuthPersistence = {
  client: {
    findFirst: (args: {
      where: {
        phone?: string;
        id?: string;
        organizationId: string;
      };
    }) => Promise<ClientAuthRecord | null>;
    update: (args: {
      where: { id: string };
      data: {
        name: string | null;
        email: string | null;
      };
    }) => Promise<ClientAuthRecord>;
    create: (args: {
      data: {
        phone: string;
        name?: string;
        email?: string;
        organizationId: string;
      };
    }) => Promise<ClientAuthRecord>;
  };
  auditLog: {
    create: (args: {
      data: Prisma.AuditLogUncheckedCreateInput;
    }) => Promise<unknown>;
  };
};

type ClientAuthNotificationsPort = Pick<typeof notificationsService, 'requestSms'>;

type ClientAuthServiceDependencies = {
  prismaClient: ClientAuthPersistence;
  loadRedis: () => Promise<ClientAuthRedisClient>;
  notifications: ClientAuthNotificationsPort;
  otpTtlSeconds: number;
  resendCooldownSeconds: number;
  verifyMaxAttempts: number;
  verifyBlockSeconds: number;
  generateOtpCode: () => string;
  issueAccessToken: (payload: ClientAccessTokenPayload) => string;
  refreshTokens?: typeof clientRefreshTokenStore;
  now: () => Date;
};

const otpKeyPrefix = 'client:otp';
const otpCooldownKeyPrefix = 'client:otp-cooldown';
const otpVerifyAttemptsKeyPrefix = 'client:otp-verify-attempts';
const otpVerifyBlockKeyPrefix = 'client:otp-verify-block';


const maskPhoneNumber = (phone: string) => {
  const normalizedPhone = normalizePhoneNumber(phone);
  const visiblePrefixLength = normalizedPhone.startsWith('+') ? 4 : 3;
  const visibleSuffixLength = 2;
  const hiddenLength = Math.max(3, normalizedPhone.length - visiblePrefixLength - visibleSuffixLength);

  return `${normalizedPhone.slice(0, visiblePrefixLength)}${'*'.repeat(hiddenLength)}${normalizedPhone.slice(-visibleSuffixLength)}`;
};

const buildOtpKey = (organizationId: string, phone: string) => `${otpKeyPrefix}:${organizationId}:${normalizePhoneNumber(phone)}`;
const buildOtpCooldownKey = (organizationId: string, phone: string) =>
  `${otpCooldownKeyPrefix}:${organizationId}:${normalizePhoneNumber(phone)}`;
const buildOtpVerifyAttemptsKey = (organizationId: string, phone: string) =>
  `${otpVerifyAttemptsKeyPrefix}:${organizationId}:${normalizePhoneNumber(phone)}`;
const buildOtpVerifyBlockKey = (organizationId: string, phone: string) =>
  `${otpVerifyBlockKeyPrefix}:${organizationId}:${normalizePhoneNumber(phone)}`;

const ensureRedis = async () => {
  const redis = getRedis();

  if (redis.status === 'wait') {
    await redis.connect();
  }

  return redis;
};

const issueClientAccessToken = (payload: ClientAccessTokenPayload) =>
  jwt.sign({ ...payload, tokenVersion: 2 }, env.JWT_SECRET, {
    expiresIn: env.CLIENT_JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });

const toAuditJson = (value: Record<string, unknown>) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const createClientAuthService = (dependencies: ClientAuthServiceDependencies) => {
  const auditEvent = async ({
    action,
    organizationId,
    payload,
    entityType,
    entityId,
  }: {
    action: string;
    organizationId: string;
    payload: Record<string, unknown>;
    entityType?: string;
    entityId?: string;
  }) => {
    const requestContext = getRequestContext();

    await dependencies.prismaClient.auditLog.create({
      data: {
        userId: requestContext?.userId,
        action,
        entityType: entityType ?? 'ClientAuth',
        entityId,
        organizationId,
        ipAddress: requestContext?.ipAddress,
        userAgent: requestContext?.userAgent,
        newData: toAuditJson(payload),
      },
    });
  };

  const readActiveBlockTtl = async (redis: ClientAuthRedisClient, organizationId: string, phone: string) => {
    const ttl = await redis.ttl(buildOtpVerifyBlockKey(organizationId, phone));
    return ttl > 0 ? ttl : 0;
  };

  const readOtpState = (serializedOtp: string): PersistedOtpState | null => {
    try {
      const parsed = JSON.parse(serializedOtp) as Partial<PersistedOtpState>;

      if (
        typeof parsed.code !== 'string' ||
        typeof parsed.phone !== 'string' ||
        typeof parsed.organizationId !== 'string' ||
        typeof parsed.sentAt !== 'string'
      ) {
        return null;
      }

      return parsed as PersistedOtpState;
    } catch {
      return null;
    }
  };

  return {
    normalizePhoneNumber,

    verifyAccessToken(token: string) {
      const payload = jwt.verify(token, env.JWT_SECRET) as Partial<ClientAccessTokenPayload> & { tokenVersion?: number };

      if (
        payload.type !== 'client' ||
        payload.tokenVersion !== 2 ||
        !payload.id ||
        !payload.phone ||
        !payload.organizationId
      ) {
        throw new DomainError('Invalid client token', 'CLIENT_TOKEN_INVALID', 401);
      }

      return payload as ClientAccessTokenPayload;
    },

    async sendOtp(phone: string, organizationId: string) {
      const normalizedPhone = normalizePhoneNumber(phone);
      const maskedPhone = maskPhoneNumber(normalizedPhone);
      const redis = await dependencies.loadRedis();
      const cooldownKey = buildOtpCooldownKey(organizationId, normalizedPhone);
      const attemptsKey = buildOtpVerifyAttemptsKey(organizationId, normalizedPhone);
      const activeCooldown = await redis.ttl(cooldownKey);

      if (activeCooldown > 0) {
        await auditEvent({
          action: 'CLIENT_OTP_SEND_RATE_LIMITED',
          organizationId,
          payload: {
            phone: maskedPhone,
            cooldownRemainingSeconds: activeCooldown,
          },
        });

        throw new ConflictError('Poți solicita un nou cod după expirarea cooldown-ului.', 'CLIENT_OTP_RATE_LIMITED');
      }

      const code = dependencies.generateOtpCode();
      const otpKey = buildOtpKey(organizationId, normalizedPhone);

      await redis.set(
        otpKey,
        JSON.stringify({
          code,
          phone: normalizedPhone,
          organizationId,
          sentAt: dependencies.now().toISOString(),
        } satisfies PersistedOtpState),
        'EX',
        dependencies.otpTtlSeconds
      );
      await redis.set(cooldownKey, '1', 'EX', dependencies.resendCooldownSeconds);
      await redis.del(attemptsKey);

      await dependencies.notifications.requestSms({
        to: normalizedPhone,
        template: 'otp',
        vars: {
          code,
        },
      });

      await auditEvent({
        action: 'CLIENT_OTP_SENT',
        organizationId,
        payload: {
          phone: maskedPhone,
          ttlSeconds: dependencies.otpTtlSeconds,
          resendCooldownSeconds: dependencies.resendCooldownSeconds,
        },
      });

      return {
        ttlSeconds: dependencies.otpTtlSeconds,
        ...(env.NODE_ENV === 'test' ? { debugCode: code } : {}),
      };
    },

    async verifyOtp(input: {
      phone: string;
      code: string;
      name?: string;
      email?: string;
      organizationId: string;
    }) {
      const normalizedPhone = normalizePhoneNumber(input.phone);
      const maskedPhone = maskPhoneNumber(normalizedPhone);
      const redis = await dependencies.loadRedis();
      const otpKey = buildOtpKey(input.organizationId, normalizedPhone);
      const cooldownKey = buildOtpCooldownKey(input.organizationId, normalizedPhone);
      const attemptsKey = buildOtpVerifyAttemptsKey(input.organizationId, normalizedPhone);
      const blockKey = buildOtpVerifyBlockKey(input.organizationId, normalizedPhone);
      const activeBlockTtl = await readActiveBlockTtl(redis, input.organizationId, normalizedPhone);

      if (activeBlockTtl > 0) {
        await auditEvent({
          action: 'CLIENT_OTP_VERIFY_BLOCKED',
          organizationId: input.organizationId,
          payload: {
            phone: maskedPhone,
            blockedRemainingSeconds: activeBlockTtl,
            maxAttempts: dependencies.verifyMaxAttempts,
          },
        });

        throw new DomainError(
          'Prea multe încercări greșite. Verificarea codului OTP este blocată temporar.',
          'CLIENT_OTP_VERIFY_BLOCKED',
          429
        );
      }

      const serializedOtp = await redis.get(otpKey);

      if (!serializedOtp) {
        await auditEvent({
          action: 'CLIENT_OTP_VERIFY_FAILED',
          organizationId: input.organizationId,
          payload: {
            phone: maskedPhone,
            reason: 'OTP_EXPIRED_OR_MISSING',
          },
        });

        throw new DomainError('Codul OTP a expirat sau nu există.', 'CLIENT_OTP_EXPIRED', 401);
      }

      const otpState = readOtpState(serializedOtp);

      if (!otpState) {
        await redis.del(otpKey);
        await auditEvent({
          action: 'CLIENT_OTP_VERIFY_FAILED',
          organizationId: input.organizationId,
          payload: {
            phone: maskedPhone,
            reason: 'OTP_STATE_INVALID',
          },
        });

        throw new DomainError('Codul OTP a expirat sau nu există.', 'CLIENT_OTP_EXPIRED', 401);
      }

      if (otpState.code !== input.code) {
        const attemptCount = await redis.incr(attemptsKey);

        if (attemptCount === 1) {
          await redis.expire(attemptsKey, dependencies.otpTtlSeconds);
        }

        if (attemptCount >= dependencies.verifyMaxAttempts) {
          await redis.set(blockKey, '1', 'EX', dependencies.verifyBlockSeconds);
          await redis.del(attemptsKey);
          await auditEvent({
            action: 'CLIENT_OTP_VERIFY_BLOCKED',
            organizationId: input.organizationId,
            payload: {
              phone: maskedPhone,
              reason: 'INVALID_CODE',
              attemptCount,
              maxAttempts: dependencies.verifyMaxAttempts,
              blockedForSeconds: dependencies.verifyBlockSeconds,
            },
          });

          throw new DomainError(
            'Prea multe încercări greșite. Verificarea codului OTP este blocată temporar.',
            'CLIENT_OTP_VERIFY_BLOCKED',
            429
          );
        }

        await auditEvent({
          action: 'CLIENT_OTP_VERIFY_FAILED',
          organizationId: input.organizationId,
          payload: {
            phone: maskedPhone,
            reason: 'INVALID_CODE',
            attemptCount,
            attemptsRemaining: dependencies.verifyMaxAttempts - attemptCount,
            maxAttempts: dependencies.verifyMaxAttempts,
          },
        });

        throw new DomainError('Codul OTP este invalid.', 'CLIENT_OTP_INVALID', 401);
      }

      const existingClient = await dependencies.prismaClient.client.findFirst({
        where: {
          phone: normalizedPhone,
          organizationId: input.organizationId,
        },
      });

      const client = existingClient
        ? await dependencies.prismaClient.client.update({
            where: {
              id: existingClient.id,
            },
            data: {
              name: input.name ?? existingClient.name,
              email: input.email ?? existingClient.email,
            },
          })
        : await dependencies.prismaClient.client.create({
            data: {
              phone: normalizedPhone,
              name: input.name,
              email: input.email,
              organizationId: input.organizationId,
            },
          });

      await redis.del(otpKey, cooldownKey, attemptsKey, blockKey);

      const accessToken = dependencies.issueAccessToken({
        id: client.id,
        phone: client.phone,
        name: client.name ?? undefined,
        email: client.email ?? undefined,
        organizationId: input.organizationId,
        type: 'client',
      });
      const refreshToken = await dependencies.refreshTokens?.issue({
        clientId: client.id,
        organizationId: input.organizationId,
      });

      await auditEvent({
        action: 'CLIENT_OTP_VERIFIED',
        organizationId: input.organizationId,
        entityType: 'Client',
        entityId: client.id,
        payload: {
          phone: maskedPhone,
          clientId: client.id,
        },
      });

      return {
        accessToken,
        refreshToken,
        client: {
          id: client.id,
          phone: client.phone,
          name: client.name ?? undefined,
          email: client.email ?? undefined,
          organizationId: input.organizationId,
        },
      };
    },

    async refresh(refreshToken: string | undefined, organizationId: string) {
      if (!refreshToken || !dependencies.refreshTokens) {
        return null;
      }

      const currentSession = await dependencies.refreshTokens.resolve(refreshToken);
      if (!currentSession || currentSession.organizationId !== organizationId) {
        return null;
      }

      const rotatedSession = await dependencies.refreshTokens.rotate(refreshToken);
      if (!rotatedSession) {
        return null;
      }

      const client = await dependencies.prismaClient.client.findFirst({
        where: {
          id: rotatedSession.session.clientId,
          organizationId: rotatedSession.session.organizationId,
        },
      });

      if (!client) {
        await dependencies.refreshTokens.revoke(rotatedSession.refreshToken);
        return null;
      }

      return {
        accessToken: dependencies.issueAccessToken({
          id: client.id,
          phone: client.phone,
          name: client.name ?? undefined,
          email: client.email ?? undefined,
          organizationId,
          type: 'client',
        }),
        refreshToken: rotatedSession.refreshToken,
        client: {
          id: client.id,
          phone: client.phone,
          name: client.name ?? undefined,
          email: client.email ?? undefined,
          organizationId,
        },
      };
    },

    async revokeRefreshToken(refreshToken?: string) {
      await dependencies.refreshTokens?.revoke(refreshToken);
    },
  };
};

export const clientAuthService = createClientAuthService({
  prismaClient: prisma,
  loadRedis: ensureRedis,
  notifications: notificationsService,
  otpTtlSeconds: env.CLIENT_OTP_TTL_SECONDS,
  resendCooldownSeconds: env.CLIENT_OTP_RESEND_COOLDOWN_SECONDS,
  verifyMaxAttempts: env.CLIENT_OTP_VERIFY_MAX_ATTEMPTS,
  verifyBlockSeconds: env.CLIENT_OTP_VERIFY_BLOCK_SECONDS,
  generateOtpCode: () => randomInt(100000, 1000000).toString(),
  issueAccessToken: issueClientAccessToken,
  refreshTokens: clientRefreshTokenStore,
  now: () => new Date(),
});

export { createClientAuthService };

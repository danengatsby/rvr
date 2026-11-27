import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, DomainError } from '@/shared/domain/domain.error';
import { createClientAuthService } from '@/modules/client/client-auth.service';

type StoredEntry = {
  value: string;
  ttlSeconds: number | null;
};

class FakeRedis {
  private readonly entries = new Map<string, StoredEntry>();

  async ttl(key: string) {
    const entry = this.entries.get(key);

    if (!entry) {
      return -2;
    }

    return entry.ttlSeconds ?? -1;
  }

  async get(key: string) {
    return this.entries.get(key)?.value ?? null;
  }

  async set(key: string, value: string, _mode: 'EX', durationSeconds: number) {
    this.entries.set(key, {
      value,
      ttlSeconds: durationSeconds,
    });

    return 'OK';
  }

  async del(...keys: string[]) {
    let deleted = 0;

    keys.forEach((key) => {
      if (this.entries.delete(key)) {
        deleted += 1;
      }
    });

    return deleted;
  }

  async incr(key: string) {
    const currentValue = Number(this.entries.get(key)?.value ?? '0');
    const nextValue = currentValue + 1;
    const currentTtl = this.entries.get(key)?.ttlSeconds ?? null;

    this.entries.set(key, {
      value: String(nextValue),
      ttlSeconds: currentTtl,
    });

    return nextValue;
  }

  async expire(key: string, durationSeconds: number) {
    const entry = this.entries.get(key);

    if (!entry) {
      return 0;
    }

    this.entries.set(key, {
      ...entry,
      ttlSeconds: durationSeconds,
    });

    return 1;
  }
}

const buildOtpKey = (organizationId: string, phone: string) => `client:otp:${organizationId}:${phone}`;
const buildCooldownKey = (organizationId: string, phone: string) => `client:otp-cooldown:${organizationId}:${phone}`;
const buildAttemptsKey = (organizationId: string, phone: string) => `client:otp-verify-attempts:${organizationId}:${phone}`;
const buildBlockKey = (organizationId: string, phone: string) => `client:otp-verify-block:${organizationId}:${phone}`;

describe('clientAuthService OTP hardening', () => {
  const organizationId = '00000000-0000-0000-0000-000000000010';
  const phone = '+40740111222';
  const auditEntries: Array<{ data: { action: string; newData?: unknown; entityId?: string | undefined } }> = [];
  const fakeRedis = new FakeRedis();
  const prismaClient = {
    client: {
      findFirst: async () => null,
      update: async () => {
        throw new Error('update should not be called in these tests');
      },
      create: async () => {
        throw new Error('create should not be called in these tests');
      },
    },
    auditLog: {
      create: async (args: { data: { action: string; newData?: unknown; entityId?: string | undefined } }) => {
        auditEntries.push(args);
      },
    },
  };
  const service = createClientAuthService({
    prismaClient,
    loadRedis: async () => fakeRedis,
    notifications: {
      requestSms: async () => undefined,
    },
    otpTtlSeconds: 300,
    resendCooldownSeconds: 60,
    verifyMaxAttempts: 3,
    verifyBlockSeconds: 120,
    generateOtpCode: () => '123456',
    issueAccessToken: () => 'client-token',
    now: () => new Date('2026-03-26T09:00:00.000Z'),
  });

  beforeEach(async () => {
    auditEntries.length = 0;
    await fakeRedis.del(
      buildOtpKey(organizationId, phone),
      buildCooldownKey(organizationId, phone),
      buildAttemptsKey(organizationId, phone),
      buildBlockKey(organizationId, phone)
    );
  });

  it('keeps resend cooldown enforced and audits the rate-limited request', async () => {
    await fakeRedis.set(buildCooldownKey(organizationId, phone), '1', 'EX', 42);

    await expect(service.sendOtp(phone, organizationId)).rejects.toMatchObject<Partial<ConflictError>>({
      code: 'CLIENT_OTP_RATE_LIMITED',
      message: 'Poți solicita un nou cod după expirarea cooldown-ului.',
    });

    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]?.data.action).toBe('CLIENT_OTP_SEND_RATE_LIMITED');
    expect(auditEntries[0]?.data.newData).toMatchObject({
      cooldownRemainingSeconds: 42,
      phone: '+407******22',
    });
  });

  it('blocks OTP verification after the configured number of wrong attempts and audits failures', async () => {
    await fakeRedis.set(
      buildOtpKey(organizationId, phone),
      JSON.stringify({
        code: '123456',
        phone,
        organizationId,
        sentAt: '2026-03-26T09:00:00.000Z',
      }),
      'EX',
      300
    );

    await expect(
      service.verifyOtp({
        phone,
        code: '000000',
        organizationId,
      })
    ).rejects.toMatchObject<Partial<DomainError>>({
      code: 'CLIENT_OTP_INVALID',
      statusCode: 401,
    });

    await expect(
      service.verifyOtp({
        phone,
        code: '111111',
        organizationId,
      })
    ).rejects.toMatchObject<Partial<DomainError>>({
      code: 'CLIENT_OTP_INVALID',
      statusCode: 401,
    });

    await expect(
      service.verifyOtp({
        phone,
        code: '222222',
        organizationId,
      })
    ).rejects.toMatchObject<Partial<DomainError>>({
      code: 'CLIENT_OTP_VERIFY_BLOCKED',
      statusCode: 429,
    });

    await expect(
      service.verifyOtp({
        phone,
        code: '123456',
        organizationId,
      })
    ).rejects.toMatchObject<Partial<DomainError>>({
      code: 'CLIENT_OTP_VERIFY_BLOCKED',
      statusCode: 429,
    });

    expect(await fakeRedis.ttl(buildBlockKey(organizationId, phone))).toBe(120);
    expect(auditEntries.map((entry) => entry.data.action)).toEqual([
      'CLIENT_OTP_VERIFY_FAILED',
      'CLIENT_OTP_VERIFY_FAILED',
      'CLIENT_OTP_VERIFY_BLOCKED',
      'CLIENT_OTP_VERIFY_BLOCKED',
    ]);
    expect(auditEntries[1]?.data.newData).toMatchObject({
      attemptCount: 2,
      attemptsRemaining: 1,
      reason: 'INVALID_CODE',
    });
    expect(auditEntries[2]?.data.newData).toMatchObject({
      attemptCount: 3,
      blockedForSeconds: 120,
      reason: 'INVALID_CODE',
    });
    expect(auditEntries[3]?.data.newData).toMatchObject({
      blockedRemainingSeconds: 120,
    });
  });
});

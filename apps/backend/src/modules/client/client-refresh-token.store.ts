import { randomUUID } from 'node:crypto';
import { getRedis } from '@/config/redis';
import { env } from '@/config/env';

export type ClientRefreshSession = { clientId: string; organizationId: string };

const PREFIX = 'client:refresh-token';
const keyFor = (token: string) => `${PREFIX}:${token}`;
const ROTATION_GRACE_SECONDS = 10;

const rotateScript = `
  local currentRaw = redis.call('GET', KEYS[1])
  if not currentRaw then return nil end
  local current = cjson.decode(currentRaw)
  if current.session and current.replacement then
    local replacementSession = redis.call('GET', ARGV[3] .. ':' .. current.replacement)
    if not replacementSession then return nil end
    return { cjson.encode(current.session), current.replacement }
  end
  local nextToken = ARGV[2]
  redis.call('SET', KEYS[2], currentRaw, 'EX', ARGV[1])
  redis.call('SET', KEYS[1], cjson.encode({ session = current, replacement = nextToken }), 'EX', ARGV[4])
  return { currentRaw, nextToken }
`;

const ensureRedisConnection = async () => {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  return redis;
};

const getTtlSeconds = () => {
  const value = env.CLIENT_REFRESH_TOKEN_EXPIRES_IN;
  const match = /^([1-9]\d*)([smhd])$/.exec(value);
  if (!match) {
    throw new Error('CLIENT_REFRESH_TOKEN_EXPIRES_IN must use s, m, h, or d units.');
  }
  const amount = Number(match[1]);
  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] as 's' | 'm' | 'h' | 'd'];
  return amount * multiplier;
};

export const clientRefreshTokenStore = {
  async issue(session: ClientRefreshSession) {
    const token = randomUUID();
    const redis = await ensureRedisConnection();
    await redis.set(keyFor(token), JSON.stringify(session), 'EX', getTtlSeconds());
    return token;
  },

  async resolve(token: string): Promise<ClientRefreshSession | null> {
    const redis = await ensureRedisConnection();
    const value = await redis.get(keyFor(token));
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as Partial<ClientRefreshSession> & { session?: Partial<ClientRefreshSession> };
      const session = parsed.session ?? parsed;
      return typeof session.clientId === 'string' && typeof session.organizationId === 'string'
        ? { clientId: session.clientId, organizationId: session.organizationId }
        : null;
    } catch {
      return null;
    }
  },

  async rotate(token: string): Promise<{ session: ClientRefreshSession; refreshToken: string } | null> {
    const nextToken = randomUUID();
    const redis = await ensureRedisConnection();
    const result = await redis.eval(
      rotateScript,
      2,
      keyFor(token),
      keyFor(nextToken),
      String(getTtlSeconds()),
      nextToken,
      PREFIX,
      String(ROTATION_GRACE_SECONDS)
    );
    if (!Array.isArray(result) || result.length !== 2) return null;

    try {
      const sessionValue = result[0];
      const replacementToken = result[1];
      if (typeof sessionValue !== 'string' || typeof replacementToken !== 'string') return null;
      const session = JSON.parse(sessionValue) as Partial<ClientRefreshSession>;
      if (typeof session.clientId !== 'string' || typeof session.organizationId !== 'string') return null;
      return {
        session: { clientId: session.clientId, organizationId: session.organizationId },
        refreshToken: replacementToken,
      };
    } catch {
      return null;
    }
  },

  async revoke(token?: string) {
    if (!token) return;
    const redis = await ensureRedisConnection();
    const key = keyFor(token);
    const value = await redis.get(key);
    if (value) {
      try {
        const parsed = JSON.parse(value) as { replacement?: unknown };
        if (typeof parsed.replacement === 'string') {
          await redis.del(keyFor(parsed.replacement), key);
          return;
        }
      } catch {
        // Remove malformed refresh-token records as well.
      }
    }
    await redis.del(key);
  },
};

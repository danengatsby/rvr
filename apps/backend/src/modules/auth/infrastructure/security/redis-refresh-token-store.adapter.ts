import { randomUUID } from 'node:crypto';
import { getRedis } from '@/config/redis';
import type { RefreshTokenStorePort } from '@/modules/auth/domain/ports';
import { getRefreshTokenTtlSeconds } from '@/modules/auth/infrastructure/security/refresh-token-ttl';

const refreshTokenPrefix = 'auth:refresh-token';
const userRefreshTokensPrefix = 'auth:refresh-user-tokens';

const getKey = (token: string) => `${refreshTokenPrefix}:${token}`;
const getUserTokensKey = (userId: string) => `${userRefreshTokensPrefix}:${userId}`;

const ensureRedisConnection = async () => {
  const redis = getRedis();

  if (redis.status === 'wait') {
    await redis.connect();
  }

  return redis;
};

const rotateRefreshTokenScript = `
  local oldKey = KEYS[1]
  local oldToken = ARGV[1]
  local newToken = ARGV[2]
  local ttlSeconds = tonumber(ARGV[3])
  local refreshTokenPrefix = ARGV[4]
  local userRefreshTokensPrefix = ARGV[5]

  local userId = redis.call('GET', oldKey)
  if not userId then
    return nil
  end

  local userTokensKey = userRefreshTokensPrefix .. ':' .. userId
  redis.call('DEL', oldKey)
  redis.call('SREM', userTokensKey, oldToken)
  redis.call('SET', refreshTokenPrefix .. ':' .. newToken, userId, 'EX', ttlSeconds)
  redis.call('SADD', userTokensKey, newToken)
  redis.call('EXPIRE', userTokensKey, ttlSeconds)

  return { userId, newToken }
`;

const revokeAllRefreshTokensScript = `
  local tokenSetKey = KEYS[1]
  local refreshTokenPrefix = ARGV[1]
  local tokens = redis.call('SMEMBERS', tokenSetKey)
  for _, token in ipairs(tokens) do
    redis.call('DEL', refreshTokenPrefix .. ':' .. token)
  end
  redis.call('DEL', tokenSetKey)
  return #tokens
`;

export const redisRefreshTokenStoreAdapter: RefreshTokenStorePort = {
  async issue(userId: string) {
    const token = randomUUID();
    const redis = await ensureRedisConnection();
    const ttlSeconds = getRefreshTokenTtlSeconds();

    await redis
      .multi()
      .set(getKey(token), userId, 'EX', ttlSeconds)
      .sadd(getUserTokensKey(userId), token)
      .expire(getUserTokensKey(userId), ttlSeconds)
      .exec();

    return token;
  },

  async resolve(token: string) {
    const redis = await ensureRedisConnection();

    const userId = await redis.get(getKey(token));
    return userId ? { token, userId } : null;
  },

  async rotate(token: string) {
    const redis = await ensureRedisConnection();
    const nextRefreshToken = randomUUID();
    const result = await redis.eval(
      rotateRefreshTokenScript,
      1,
      getKey(token),
      token,
      nextRefreshToken,
      String(getRefreshTokenTtlSeconds()),
      refreshTokenPrefix,
      userRefreshTokensPrefix
    );

    if (!Array.isArray(result) || result.length !== 2) {
      return null;
    }

    const [userId, refreshToken] = result;

    if (typeof userId !== 'string' || typeof refreshToken !== 'string') {
      return null;
    }

    return {
      userId,
      refreshToken,
    };
  },

  async revoke(token?: string) {
    if (!token) {
      return;
    }

    const redis = await ensureRedisConnection();
    const userId = await redis.get(getKey(token));

    const transaction = redis.multi().del(getKey(token));
    if (userId) {
      transaction.srem(getUserTokensKey(userId), token);
    }

    await transaction.exec();
  },

  async revokeAllForUser(userId: string) {
    const redis = await ensureRedisConnection();
    await redis.eval(
      revokeAllRefreshTokensScript,
      1,
      getUserTokensKey(userId),
      refreshTokenPrefix
    );
  },
};

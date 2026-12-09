import type { Store } from 'express-rate-limit';
import { getRedis } from '@/config/redis';

const incrementScript = `
  local count = redis.call('INCR', KEYS[1])
  local ttl = redis.call('PTTL', KEYS[1])
  if ttl < 0 then
    ttl = tonumber(ARGV[1])
    redis.call('PEXPIRE', KEYS[1], ttl)
  end
  return { count, ttl }
`;

const decrementScript = `
  local count = tonumber(redis.call('GET', KEYS[1]) or '0')
  if count > 0 then
    return redis.call('DECR', KEYS[1])
  end
  return 0
`;

const ensureRedisConnection = async () => {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  return redis;
};

export const createRedisRateLimitStore = (prefix: string, windowMs: number): Store => {
  const keyFor = (key: string) => `${prefix}:${key}`;

  return {
    localKeys: false,
    async increment(key) {
      const redis = await ensureRedisConnection();
      const result = await redis.eval(incrementScript, 1, keyFor(key), String(windowMs));
      const [totalHits, ttl] = result as [number | string, number | string];
      const ttlMs = Math.max(0, Number(ttl));

      return {
        totalHits: Number(totalHits),
        resetTime: new Date(Date.now() + ttlMs),
      };
    },
    async decrement(key) {
      const redis = await ensureRedisConnection();
      await redis.eval(decrementScript, 1, keyFor(key));
    },
    async resetKey(key) {
      const redis = await ensureRedisConnection();
      await redis.del(keyFor(key));
    },
  };
};

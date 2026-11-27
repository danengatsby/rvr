import IORedis from 'ioredis';
import { env } from '@/config/env';

let redisClient: IORedis | null = null;

export const getRedis = () => {
  if (!redisClient) {
    redisClient = new IORedis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
  }

  return redisClient;
};

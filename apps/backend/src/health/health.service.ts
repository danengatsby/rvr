import { prisma } from '@/config/database';
import { getRedis } from '@/config/redis';

export const healthService = {
  async checkLiveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  },

  async checkReadiness() {
    const databaseStartedAt = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const databaseLatencyMs = Date.now() - databaseStartedAt;

    const redis = getRedis();
    const redisStartedAt = Date.now();

    if (redis.status === 'wait') {
      await redis.connect();
    }

    await redis.ping();
    const redisLatencyMs = Date.now() - redisStartedAt;

    return {
      status: 'ready',
      databaseLatencyMs,
      redisLatencyMs,
    };
  },

  async getDetailedHealth() {
    const readiness = await this.checkReadiness();
    const redis = getRedis();

    return {
      ...readiness,
      redisStatus: redis.status,
      service: 'taxi-backend',
    };
  },
};

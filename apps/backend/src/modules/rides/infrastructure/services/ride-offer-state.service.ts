import { env } from '@/config/env';
import { getRedis } from '@/config/redis';

const getAttemptedDriversKey = (rideId: string) => `ride:offer:attempted:${rideId}`;

const getRedisClient = async () => {
  const redis = getRedis();

  if (redis.status === 'wait') {
    await redis.connect();
  }

  return redis;
};

export const rideOfferStateService = {
  async addAttemptedDriver(rideId: string, driverId: string) {
    const redis = await getRedisClient();
    const key = getAttemptedDriversKey(rideId);

    await redis.multi().sadd(key, driverId).expire(key, env.DRIVER_RIDE_OFFER_STATE_TTL_SECONDS).exec();
  },

  async listAttemptedDriverIds(rideId: string) {
    const redis = await getRedisClient();
    return redis.smembers(getAttemptedDriversKey(rideId));
  },

  async clearRide(rideId: string) {
    const redis = await getRedisClient();
    await redis.del(getAttemptedDriversKey(rideId));
  },
};

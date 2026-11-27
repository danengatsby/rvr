import { env } from '@/config/env';
import { createQueue } from '@/jobs/queue';

export type RideOfferTimeoutJobData = {
  rideId: string;
  driverId: string;
  assignedAt: string;
};

const rideOfferQueue = createQueue('ride-offers');

export const rideOfferQueueService = {
  async scheduleRideOfferTimeout(payload: RideOfferTimeoutJobData) {
    const assignedAt = new Date(payload.assignedAt).getTime();
    const delay = Math.max(0, assignedAt + env.DRIVER_RIDE_OFFER_TIMEOUT_MS - Date.now());
    await rideOfferQueue.add('ride-offer-timeout', payload, {
      delay,
      jobId: `ride-offer-timeout:${payload.rideId}:${payload.driverId}:${assignedAt}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 1_000 },
      removeOnFail: false,
    });
  },

  getQueue() {
    return rideOfferQueue;
  },
};

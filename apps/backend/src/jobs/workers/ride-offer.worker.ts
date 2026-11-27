import { rideOfferReassignmentService } from '@/modules/rides/application/services/ride-offer-reassignment.service';
import { rideOfferQueueService } from '@/modules/rides/infrastructure/services/ride-offer-queue.service';
import { ridesRepository } from '@/repositories/rides.repository';
import { ConflictError, ForbiddenError } from '@/shared/domain/domain.error';
import { logger } from '@/utils/logger';

export type RideOfferWorkerHandle = {
  stop: () => Promise<void>;
};

export const startRideOfferWorker = (): RideOfferWorkerHandle => {
  const queue = rideOfferQueueService.getQueue();

  void queue.process('ride-offer-timeout', async (job) => {
    const { rideId, driverId, assignedAt } = job.data as {
      rideId: string;
      driverId: string;
      assignedAt: string;
    };
    const ride = await ridesRepository.findById(rideId);

    if (
      !ride ||
      ride.driverId !== driverId ||
      ride.status !== 'ASSIGNED' ||
      ride.assignedAt !== assignedAt
    ) {
      return;
    }

    try {
      await rideOfferReassignmentService.reassignAfterDriverDecline(rideId, driverId);
    } catch (error) {
      if (error instanceof ConflictError || error instanceof ForbiddenError) {
        logger.info('Ignored stale ride offer timeout job', {
          rideId,
          driverId,
          code: error.code,
        });
        return;
      }

      throw error;
    }
  });

  queue.on('failed', (job, error) => {
    logger.error('Ride offer worker job failed', {
      rideId: job?.data?.rideId,
      driverId: job?.data?.driverId,
      error,
    });
  });

  logger.info('Ride offer worker started');

  return {
    async stop() {
      await queue.close();
      logger.info('Ride offer worker stopped');
    },
  };
};

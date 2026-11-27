import type { RideStatus } from '@/types/models.types';

const allowedTransitions: Record<RideStatus, RideStatus[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['DRIVER_ON_WAY', 'CANCELLED'],
  DRIVER_ON_WAY: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const assertRideTransition = (currentStatus: RideStatus, nextStatus: RideStatus) => {
  if (!allowedTransitions[currentStatus].includes(nextStatus)) {
    throw new Error(`Invalid ride transition ${currentStatus} -> ${nextStatus}`);
  }
};

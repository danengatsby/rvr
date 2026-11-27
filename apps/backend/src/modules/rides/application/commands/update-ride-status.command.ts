import type { RideCancelReason, RideStatus } from '@/types/models.types';

export type UpdateRideStatusCommand = {
  rideId: string;
  status: RideStatus;
  cancelReason?: RideCancelReason;
};

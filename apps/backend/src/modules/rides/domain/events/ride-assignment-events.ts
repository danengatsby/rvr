import type { RideDomainEvent } from '@/modules/rides/domain/events/ride.domain-event';
import type { RideAssignmentScoreBreakdown, RideAssignmentSource } from '@taxi/shared';

export type CreateRideAssignmentEventsInput = {
  rideId: string;
  driverId: string;
  vehicleId?: string;
  source: RideAssignmentSource;
  previousDriverId?: string;
  previousVehicleId?: string;
  requestedByUserId?: string;
  reason?: string;
  score?: RideAssignmentScoreBreakdown;
  occurredAt?: string;
};

export const createRideAssignmentDomainEvents = ({
  rideId,
  driverId,
  vehicleId,
  source,
  previousDriverId,
  previousVehicleId,
  requestedByUserId,
  reason,
  score,
  occurredAt = new Date().toISOString(),
}: CreateRideAssignmentEventsInput): RideDomainEvent[] => {
  const events: RideDomainEvent[] = [];

  if (previousDriverId && previousDriverId !== driverId) {
    events.push({
      type: 'ride.reassigned',
      aggregateType: 'ride',
      aggregateId: rideId,
      occurredAt,
      payload: {
        rideId,
        previousDriverId,
        newDriverId: driverId,
        previousVehicleId,
        newVehicleId: vehicleId,
        source,
        requestedByUserId,
        reason,
        score,
      },
    });
  }

  events.push(
    {
      type: 'ride.assignment-requested',
      aggregateType: 'ride',
      aggregateId: rideId,
      occurredAt,
      payload: {
        rideId,
        driverId,
        vehicleId,
        source,
        previousDriverId,
        previousVehicleId,
        requestedByUserId,
        reason,
        score,
      },
    },
    {
      type: 'ride.assigned',
      aggregateType: 'ride',
      aggregateId: rideId,
      occurredAt,
      payload: {
        rideId,
        driverId,
        vehicleId,
      },
    }
  );

  return events;
};

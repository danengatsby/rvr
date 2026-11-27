import { InvalidRideStateError } from '@/modules/rides/domain/errors/domain.error';
import { createRideAssignmentDomainEvents } from '@/modules/rides/domain/events/ride-assignment-events';
import type { RideDomainEvent } from '@/modules/rides/domain/events/ride.domain-event';
import { err, ok, type Result } from '@/modules/rides/domain/result';
import type { RideAssignmentScoreBreakdown, RideAssignmentSource } from '@taxi/shared';
import type { RideCancelReason, RideRecord, RideStatus } from '@/types/models.types';

const allowedTransitions: Record<RideStatus, RideStatus[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['DRIVER_ON_WAY', 'CANCELLED'],
  DRIVER_ON_WAY: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export class RideEntity {
  private readonly domainEvents: RideDomainEvent[] = [];

  private constructor(private state: RideRecord) {}

  static rehydrate(record: RideRecord) {
    return new RideEntity({ ...record });
  }

  assign(
    driverId: string,
    vehicleId?: string,
    options?: {
      source?: RideAssignmentSource;
      reason?: string;
      requestedByUserId?: string;
      score?: RideAssignmentScoreBreakdown;
    }
  ): Result<void, InvalidRideStateError> {
    if (this.state.status !== 'PENDING' && this.state.status !== 'ASSIGNED') {
      return err(new InvalidRideStateError(this.state.status, 'ASSIGNED'));
    }

    const previousDriverId = this.state.driverId ?? undefined;
    const previousVehicleId = this.state.vehicleId ?? undefined;

    this.state.driverId = driverId;
    this.state.vehicleId = vehicleId;
    this.state.status = 'ASSIGNED';
    this.state.assignedAt = new Date().toISOString();
    this.domainEvents.push(
      ...createRideAssignmentDomainEvents({
        rideId: this.state.id,
        driverId,
        vehicleId,
        previousDriverId,
        previousVehicleId,
        source: options?.source ?? 'MANUAL_ASSIGN',
        reason: options?.reason,
        requestedByUserId: options?.requestedByUserId,
        score: options?.score,
      })
    );

    return ok(undefined);
  }

  transitionTo(nextStatus: RideStatus, cancelReason?: RideCancelReason): Result<void, InvalidRideStateError> {
    if (!allowedTransitions[this.state.status].includes(nextStatus)) {
      return err(new InvalidRideStateError(this.state.status, nextStatus));
    }

    this.state.status = nextStatus;

    if (nextStatus === 'DRIVER_ON_WAY') {
      this.state.assignedAt = this.state.assignedAt ?? new Date().toISOString();
      this.domainEvents.push({
        type: 'ride.en_route',
        aggregateType: 'ride',
        aggregateId: this.state.id,
        occurredAt: new Date().toISOString(),
        payload: {
          rideId: this.state.id,
          driverId: this.state.driverId,
          vehicleId: this.state.vehicleId,
        },
      });
    }

    if (nextStatus === 'IN_PROGRESS') {
      this.state.startedAt = new Date().toISOString();
      this.domainEvents.push({
        type: 'ride.started',
        aggregateType: 'ride',
        aggregateId: this.state.id,
        occurredAt: new Date().toISOString(),
        payload: {
          rideId: this.state.id,
          driverId: this.state.driverId,
          vehicleId: this.state.vehicleId,
        },
      });
    }

    if (nextStatus === 'COMPLETED') {
      this.state.completedAt = new Date().toISOString();
      this.domainEvents.push({
        type: 'ride.completed',
        aggregateType: 'ride',
        aggregateId: this.state.id,
        occurredAt: new Date().toISOString(),
        payload: {
          rideId: this.state.id,
          driverId: this.state.driverId,
          vehicleId: this.state.vehicleId,
          distanceKm: this.state.distanceKm,
          price: this.state.price,
        },
      });
    }

    if (nextStatus === 'CANCELLED') {
      this.state.cancelReason = cancelReason;
      this.state.cancelledAt = new Date().toISOString();
      this.domainEvents.push({
        type: 'ride.cancelled',
        aggregateType: 'ride',
        aggregateId: this.state.id,
        occurredAt: new Date().toISOString(),
        payload: {
          rideId: this.state.id,
          driverId: this.state.driverId,
        },
      });
    }

    return ok(undefined);
  }

  toPersistencePayload() {
    return {
      driverId: this.state.driverId,
      vehicleId: this.state.vehicleId,
      status: this.state.status,
      notes: this.state.notes,
      cancelReason: this.state.cancelReason,
      assignedAt: this.state.assignedAt,
      startedAt: this.state.startedAt,
      completedAt: this.state.completedAt,
      cancelledAt: this.state.cancelledAt,
    };
  }

  pullDomainEvents() {
    return this.domainEvents.splice(0, this.domainEvents.length);
  }
}

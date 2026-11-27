import type { RideAssignmentRequestedPayload, RideReassignedPayload } from '@taxi/shared';

export type VehicleCreatedEvent = {
  type: 'vehicle.created';
  aggregateType: 'vehicle';
  aggregateId: string;
  occurredAt: string;
  payload: {
    vehicleId: string;
    plateNumber: string;
    status: string;
  };
};

export type VehicleUpdatedEvent = {
  type: 'vehicle.updated';
  aggregateType: 'vehicle';
  aggregateId: string;
  occurredAt: string;
  payload: {
    vehicleId: string;
    plateNumber: string;
    status: string;
  };
};

export type VehicleRetiredEvent = {
  type: 'vehicle.retired';
  aggregateType: 'vehicle';
  aggregateId: string;
  occurredAt: string;
  payload: {
    vehicleId: string;
    plateNumber: string;
    status: string;
  };
};

export type DriverUpdatedEvent = {
  type: 'driver.updated';
  aggregateType: 'driver';
  aggregateId: string;
  occurredAt: string;
  payload: {
    driverId: string;
    status: string;
    currentVehicleId?: string;
  };
};

export type DriverAvailabilityChangedEvent = {
  type: 'driver.availability-changed';
  aggregateType: 'driver';
  aggregateId: string;
  occurredAt: string;
  payload: {
    driverId: string;
    previousStatus: string;
    nextStatus: string;
  };
};

export type DriverVehicleChangedEvent = {
  type: 'driver.vehicle-changed';
  aggregateType: 'driver';
  aggregateId: string;
  occurredAt: string;
  payload: {
    driverId: string;
    previousVehicleId?: string;
    nextVehicleId?: string;
  };
};

export type RideAssignedOutboxEvent = {
  type: 'ride.assigned';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: {
    rideId: string;
    driverId: string;
    vehicleId?: string;
  };
};

export type RideAssignmentRequestedOutboxEvent = {
  type: 'ride.assignment-requested';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: RideAssignmentRequestedPayload;
};

export type RideReassignedOutboxEvent = {
  type: 'ride.reassigned';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: RideReassignedPayload;
};

export type RideEnRouteOutboxEvent = {
  type: 'ride.en_route';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: {
    rideId: string;
    driverId?: string;
    vehicleId?: string;
  };
};

export type RideCompletedOutboxEvent = {
  type: 'ride.completed';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: {
    rideId: string;
    driverId?: string;
    vehicleId?: string;
    distanceKm: number;
    price: number;
  };
};

export type RideStartedOutboxEvent = {
  type: 'ride.started';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: {
    rideId: string;
    driverId?: string;
    vehicleId?: string;
  };
};

export type RideCancelledOutboxEvent = {
  type: 'ride.cancelled';
  aggregateType: 'ride';
  aggregateId: string;
  occurredAt: string;
  payload: {
    rideId: string;
    driverId?: string;
  };
};

export type NotificationEmailRequestedEvent = {
  type: 'notification.email-requested';
  aggregateType: 'notification';
  aggregateId: string;
  occurredAt: string;
  payload: {
    requestId: string;
    to: string;
    template: string;
    vars?: Record<string, unknown>;
  };
};

export type NotificationSmsRequestedEvent = {
  type: 'notification.sms-requested';
  aggregateType: 'notification';
  aggregateId: string;
  occurredAt: string;
  payload: {
    requestId: string;
    to: string;
    template: string;
    vars?: Record<string, unknown>;
  };
};

export type ReportExportRequestedEvent = {
  type: 'report-export.requested';
  aggregateType: 'report-export';
  aggregateId: string;
  occurredAt: string;
  payload: {
    exportId: string;
    status: 'PENDING';
  };
};

export type ReportExportProcessingEvent = {
  type: 'report-export.processing';
  aggregateType: 'report-export';
  aggregateId: string;
  occurredAt: string;
  payload: {
    exportId: string;
    status: 'PROCESSING';
  };
};

export type ReportExportCompletedEvent = {
  type: 'report-export.completed';
  aggregateType: 'report-export';
  aggregateId: string;
  occurredAt: string;
  payload: {
    exportId: string;
    status: 'COMPLETED';
    downloadUrl: string;
  };
};

export type ReportExportFailedEvent = {
  type: 'report-export.failed';
  aggregateType: 'report-export';
  aggregateId: string;
  occurredAt: string;
  payload: {
    exportId: string;
    status: 'FAILED';
    errorMessage: string;
  };
};

export type DomainEvent =
  | VehicleCreatedEvent
  | VehicleUpdatedEvent
  | VehicleRetiredEvent
  | DriverUpdatedEvent
  | DriverAvailabilityChangedEvent
  | DriverVehicleChangedEvent
  | RideAssignmentRequestedOutboxEvent
  | RideAssignedOutboxEvent
  | RideReassignedOutboxEvent
  | RideEnRouteOutboxEvent
  | RideStartedOutboxEvent
  | RideCompletedOutboxEvent
  | RideCancelledOutboxEvent
  | NotificationEmailRequestedEvent
  | NotificationSmsRequestedEvent
  | ReportExportRequestedEvent
  | ReportExportProcessingEvent
  | ReportExportCompletedEvent
  | ReportExportFailedEvent;

export type StoredOutboxEvent = {
  id: string;
  organizationId: string | null;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: DomainEvent;
  attempts: number;
  errorMessage?: string;
  createdAt: string;
  nextAttemptAt: string;
  publishedAt?: string;
  failedAt?: string;
};

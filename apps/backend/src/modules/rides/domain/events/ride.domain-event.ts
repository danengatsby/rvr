import type {
  RideAssignedOutboxEvent,
  RideAssignmentRequestedOutboxEvent,
  RideCancelledOutboxEvent,
  RideCompletedOutboxEvent,
  RideEnRouteOutboxEvent,
  RideReassignedOutboxEvent,
  RideStartedOutboxEvent,
} from '@/shared/outbox/domain-events';

export type RideAssignmentRequestedDomainEvent = RideAssignmentRequestedOutboxEvent;
export type RideAssignedDomainEvent = RideAssignedOutboxEvent;
export type RideReassignedDomainEvent = RideReassignedOutboxEvent;
export type RideEnRouteDomainEvent = RideEnRouteOutboxEvent;
export type RideStartedDomainEvent = RideStartedOutboxEvent;
export type RideCompletedDomainEvent = RideCompletedOutboxEvent;
export type RideCancelledDomainEvent = RideCancelledOutboxEvent;

export type RideDomainEvent =
  | RideAssignmentRequestedDomainEvent
  | RideAssignedDomainEvent
  | RideReassignedDomainEvent
  | RideEnRouteDomainEvent
  | RideStartedDomainEvent
  | RideCompletedDomainEvent
  | RideCancelledDomainEvent;

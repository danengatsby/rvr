import type { Driver } from './driver.types.js';
import type { Ride, RideAssignmentRequestedPayload, RideReassignedPayload } from './ride.types.js';

export type DispatchOverviewTotals = {
  activeRides: number;
  pendingRides: number;
  availableDrivers: number;
  busyDrivers: number;
};

export type DispatchOverviewSla = {
  oldestPendingRideMinutes: number;
  pendingOver5Minutes: number;
  pendingOver10Minutes: number;
  assignedAwaitingPickup: number;
  driverEnRoute: number;
  assignedOver10Minutes: number;
  driverEnRouteOver15Minutes: number;
  corporatePendingRides: number;
  corporateOver5Minutes: number;
};

export type DispatchRideAssignmentRationale = {
  latestAssignmentRequested?: RideAssignmentRequestedPayload;
  latestReassignment?: RideReassignedPayload;
};

export type DispatchDemandHotspot = {
  zoneName: string;
  pendingRides: number;
  activeRides: number;
  corporatePendingRides: number;
  totalRides: number;
  attentionScore: number;
};

export type DispatchOverview = {
  totals: DispatchOverviewTotals;
  sla: DispatchOverviewSla;
  activeRides: Ride[];
  pendingRides: Ride[];
  availableDrivers: Driver[];
  assignmentRationaleByRideId: Record<string, DispatchRideAssignmentRationale>;
  demandHotspots: DispatchDemandHotspot[];
  generatedAt: string;
};

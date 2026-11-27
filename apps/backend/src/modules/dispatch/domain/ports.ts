import type { DispatchOverview, DispatchRideAssignmentRationale, DriverRecord, RideRecord } from '@/types/models.types';

export interface DispatchOverviewReadRepositoryPort {
  findActiveRides(): Promise<RideRecord[]>;
  findPendingRides(): Promise<RideRecord[]>;
  findAvailableDrivers(): Promise<DriverRecord[]>;
  findAllDrivers(): Promise<DriverRecord[]>;
  findAssignmentRationaleByRideIds(rideIds: string[]): Promise<Record<string, DispatchRideAssignmentRationale>>;
}

export type DispatchOverviewQueryPort = {
  execute(): Promise<DispatchOverview>;
};

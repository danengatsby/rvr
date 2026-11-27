import type { Driver } from './driver.types.js';
import type { Ride } from './ride.types.js';
import type { Vehicle } from './vehicle.types.js';
import type { LIVE_MARKER_STATUSES, REPORT_EXPORT_FORMATS } from '../constants/index.js';

export type LiveVehicleStatus = (typeof LIVE_MARKER_STATUSES)[number];

export type MapMarker = {
  id: string;
  label: string;
  lat: number;
  lng: number;
  status: LiveVehicleStatus;
};

export type RevenueSeriesPoint = {
  label: string;
  revenue: number;
};

export type RevenueByZoneReport = {
  name: string;
  value: number;
};

export type FleetUtilizationReport = {
  name: string;
  utilization: number;
};

export type DriverPerformanceReport = {
  name: string;
  revenue: number;
};

export type DashboardSummary = {
  activeRides: number;
  availableDrivers: number;
  dailyRevenue: number;
  pendingRequests: number;
  expiringDocuments: number;
  revenueSeries: RevenueSeriesPoint[];
  liveVehicles: MapMarker[];
  topDrivers: Driver[];
  unavailableVehicles: Vehicle[];
  activeRidesList: Ride[];
};

export type ReportsOverview = {
  revenueByZone: RevenueByZoneReport[];
  fleetUtilization: FleetUtilizationReport[];
  driverPerformance: DriverPerformanceReport[];
};

export type ReportExportFormat = (typeof REPORT_EXPORT_FORMATS)[number];

export type ExportJobStatus = {
  jobId: string;
  format: ReportExportFormat;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  downloadUrl?: string;
};

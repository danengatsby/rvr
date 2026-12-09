import type {
  DashboardSummary,
  DriverPerformanceReport,
  DriverRecord,
  FleetUtilizationReport,
  ReportExportFormat,
  ReportsOverview,
  RevenueByZoneReport,
  RideRecord,
  VehicleRecord,
} from '@/types/models.types';

export interface ReportsQueryRepositoryPort {
  getDashboardKpis(startOfDay: Date, nextDay: Date, expiringThreshold: Date): Promise<{
    activeRides: number;
    availableDrivers: number;
    dailyRevenue: number;
    pendingRequests: number;
    expiringDocuments: number;
  }>;
  getRevenueSeries(windowStart: Date, nextDay: Date): Promise<Array<{ day: Date; revenue: number }>>;
  getDriverDailyMetrics(
    startOfDay: Date,
    nextDay: Date
  ): Promise<Map<string, { revenueToday: number; hoursWorked: number }>>;
  getRevenueByZone(): Promise<RevenueByZoneReport[]>;
  getDriverPerformance(): Promise<DriverPerformanceReport[]>;
  getFleetUtilization(): Promise<FleetUtilizationReport[]>;
}

export interface DashboardReadRepositoryPort {
  findActiveRides(): Promise<RideRecord[]>;
  findAllDrivers(): Promise<DriverRecord[]>;
  findUnavailableVehicles(): Promise<VehicleRecord[]>;
}

export interface ReportExportPort {
  queue(jobId: string, format: ReportExportFormat, organizationId: string): Promise<void>;
  render(title: string, payload: ReportsOverview, fileName: string, organizationId: string): Promise<{ downloadUrl: string }>;
}

export interface ReportsExportStatusStorePort {
  create(jobId: string): Promise<void>;
  markProcessing(jobId: string): Promise<void>;
  markCompleted(jobId: string, downloadUrl: string): Promise<void>;
  markFailed(jobId: string, errorMessage: string): Promise<void>;
  get(jobId: string): Promise<{
    jobId: string;
    format: ReportExportFormat;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    downloadUrl?: string;
  }>;
}

export type ReportsDashboardAssemblerPort = {
  buildDashboardSummary(): Promise<DashboardSummary>;
};

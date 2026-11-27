import type {
  Driver,
  DashboardSummary,
  ExportJobStatus,
  MapMarker,
  ReportsOverview,
  Ride,
  RideStatus,
  Vehicle,
} from '@taxi/shared';

export type ApiResponse<T> = {
  data: T;
  message?: string;
};

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type RideListFilters = {
  page?: number;
  pageSize?: number;
  status?: RideStatus;
  search?: string;
};

export type ActiveRideFilters = {
  status?: RideStatus;
  search?: string;
  driverId?: string;
  zone?: string;
};

export type PublicMapConfig = {
  center: {
    lat: number;
    lng: number;
  };
  zoom: number;
  bounds: {
    latMin: number;
    latMax: number;
    lngMin: number;
    lngMax: number;
  };
  label: string;
};

export type { DashboardSummary, ExportJobStatus, MapMarker, ReportsOverview, Ride, RideStatus, Vehicle, Driver };

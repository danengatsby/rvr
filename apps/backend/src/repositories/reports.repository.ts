import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { reportsQueries } from '@/modules/reports/reports.queries';
import { getTenantContext } from '@/middleware/tenant.middleware';
import type {
  DriverPerformanceReport,
  FleetUtilizationReport,
  RevenueByZoneReport,
} from '@/types/models.types';

type DashboardKpisRow = {
  activeRides: number | bigint;
  availableDrivers: number | bigint;
  dailyRevenue: number | string | Prisma.Decimal;
  pendingRequests: number | bigint;
  expiringDocuments: number | bigint;
};

type RevenueSeriesRow = {
  day: Date;
  revenue: number | string | Prisma.Decimal;
};

type DriverDailyMetricsRow = {
  driverId: string;
  revenueToday: number | string | Prisma.Decimal;
  hoursWorked: number | string | Prisma.Decimal;
};

const toNumber = (value: number | string | bigint | Prisma.Decimal | null | undefined) => {
  if (value === null || value === undefined) {
    return 0;
  }

  return Number(value);
};

export const reportsRepository = {
  getOrganizationId() {
    const organizationId = getTenantContext()?.organizationId;
    if (!organizationId) {
      throw new Error('Tenant context is required for report queries.');
    }
    return organizationId;
  },

  async getDashboardKpis(startOfDay: Date, nextDay: Date, expiringThreshold: Date) {
    const [row] = await prisma.$queryRaw<DashboardKpisRow[]>(
      reportsQueries.dashboardKpis(this.getOrganizationId(), startOfDay, nextDay, expiringThreshold)
    );

    return {
      activeRides: Number(row?.activeRides ?? 0),
      availableDrivers: Number(row?.availableDrivers ?? 0),
      dailyRevenue: toNumber(row?.dailyRevenue),
      pendingRequests: Number(row?.pendingRequests ?? 0),
      expiringDocuments: Number(row?.expiringDocuments ?? 0),
    };
  },

  async getRevenueSeries(windowStart: Date, nextDay: Date) {
    const rows = await prisma.$queryRaw<RevenueSeriesRow[]>(
      reportsQueries.revenueSeries(
        this.getOrganizationId(),
        windowStart,
        nextDay,
        getTenantContext()?.timezone ?? 'Europe/Bucharest'
      )
    );

    return rows.map((row) => ({
      day: new Date(row.day),
      revenue: toNumber(row.revenue),
    }));
  },

  async getDriverDailyMetrics(startOfDay: Date, nextDay: Date) {
    const rows = await prisma.$queryRaw<DriverDailyMetricsRow[]>(
      reportsQueries.driverDailyMetrics(this.getOrganizationId(), startOfDay, nextDay)
    );

    return new Map(
      rows.map((row) => [
        row.driverId,
        {
          revenueToday: toNumber(row.revenueToday),
          hoursWorked: Number(toNumber(row.hoursWorked).toFixed(1)),
        },
      ])
    );
  },

  async getRevenueByZone(): Promise<RevenueByZoneReport[]> {
    const rows = await prisma.$queryRaw<Array<{ name: string; value: number | string | Prisma.Decimal }>>(
      reportsQueries.revenueByZone(this.getOrganizationId())
    );

    return rows.map((row) => ({
      name: row.name,
      value: toNumber(row.value),
    }));
  },

  async getDriverPerformance(): Promise<DriverPerformanceReport[]> {
    const rows = await prisma.$queryRaw<Array<{ name: string; revenue: number | string | Prisma.Decimal }>>(
      reportsQueries.driverPerformance(this.getOrganizationId())
    );

    return rows.map((row) => ({
      name: row.name,
      revenue: toNumber(row.revenue),
    }));
  },

  async getFleetUtilization(): Promise<FleetUtilizationReport[]> {
    const rows = await prisma.$queryRaw<Array<{ name: string; utilization: number | string | Prisma.Decimal }>>(
      reportsQueries.fleetUtilization(this.getOrganizationId())
    );

    return rows.map((row) => ({
      name: row.name,
      utilization: Math.round(toNumber(row.utilization)),
    }));
  },
};

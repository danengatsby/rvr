import type { DashboardSummary } from '@/types/models.types';
import type { DashboardReadRepositoryPort, ReportsDashboardAssemblerPort, ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';
import { getTenantContext } from '@/middleware/tenant.middleware';
import { geoConfigService } from '@/services/geo-config.service';
import { addDaysToDateKey, getDateKeyInTimeZone, startOfDateKeyInTimeZone } from '@/utils/time-zone';

const formatDateKey = (value: Date) => value.toISOString().slice(0, 10);

type Dependencies = {
  reportsRepository: ReportsQueryRepositoryPort;
  dashboardReadRepository: DashboardReadRepositoryPort;
};

export const createDashboardAssembler = ({
  reportsRepository,
  dashboardReadRepository,
}: Dependencies): ReportsDashboardAssemblerPort => ({
  async buildDashboardSummary(): Promise<DashboardSummary> {
    const mapConfig = await geoConfigService.resolveMapConfig();
    const timeZone = getTenantContext()?.timezone ?? 'Europe/Bucharest';
    const todayKey = getDateKeyInTimeZone(new Date(), timeZone);
    const today = startOfDateKeyInTimeZone(todayKey, timeZone);

    const tomorrow = startOfDateKeyInTimeZone(addDaysToDateKey(todayKey, 1), timeZone);

    const expiringThreshold = startOfDateKeyInTimeZone(addDaysToDateKey(todayKey, 30), timeZone);

    const revenueWindowStart = startOfDateKeyInTimeZone(addDaysToDateKey(todayKey, -4), timeZone);

    const [kpis, revenueRows, driverMetrics, activeRidesList, drivers, unavailableVehicles] = await Promise.all([
      reportsRepository.getDashboardKpis(today, tomorrow, expiringThreshold),
      reportsRepository.getRevenueSeries(revenueWindowStart, tomorrow),
      reportsRepository.getDriverDailyMetrics(today, tomorrow),
      dashboardReadRepository.findActiveRides(),
      dashboardReadRepository.findAllDrivers(),
      dashboardReadRepository.findUnavailableVehicles(),
    ]);

    const revenueByDay = new Map(revenueRows.map((row) => [formatDateKey(row.day), row.revenue]));
    const revenueSeries = [];

    for (let offset = 4; offset >= 0; offset -= 1) {
      const dayKey = addDaysToDateKey(todayKey, -offset);

      revenueSeries.push({
        label: new Intl.DateTimeFormat('ro-RO', { timeZone, weekday: 'short' }).format(
          startOfDateKeyInTimeZone(dayKey, timeZone)
        ),
        revenue: revenueByDay.get(dayKey) ?? 0,
      });
    }

    const topDrivers = drivers
      .map((driver) => {
        const metrics = driverMetrics.get(driver.id);

        return {
          ...driver,
          revenueToday: metrics?.revenueToday ?? 0,
          hoursWorked: metrics?.hoursWorked ?? 0,
        };
      })
      .sort((left, right) => (right.revenueToday ?? 0) - (left.revenueToday ?? 0));

    return {
      activeRides: kpis.activeRides,
      availableDrivers: kpis.availableDrivers,
      dailyRevenue: kpis.dailyRevenue,
      pendingRequests: kpis.pendingRequests,
      expiringDocuments: kpis.expiringDocuments,
      revenueSeries,
      liveVehicles: drivers.map((driver) => ({
        id: driver.id,
        label: driver.currentVehiclePlate ?? driver.fullName,
        lat: driver.currentLat ?? mapConfig.center.lat,
        lng: driver.currentLng ?? mapConfig.center.lng,
        status:
          driver.status === 'DISPONIBIL'
            ? 'online'
            : driver.status === 'DRIVER_ON_WAY' || driver.status === 'IN_CURSA'
              ? 'warning'
              : 'danger',
      })),
      topDrivers,
      unavailableVehicles,
      activeRidesList,
    };
  },
});

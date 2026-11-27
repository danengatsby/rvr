import type { DashboardSummary } from '@/types/models.types';
import type { DashboardReadRepositoryPort, ReportsDashboardAssemblerPort, ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';
import { geoConfigService } from '@/services/geo-config.service';

const formatDateKey = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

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
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const expiringThreshold = new Date(today);
    expiringThreshold.setDate(expiringThreshold.getDate() + 30);

    const revenueWindowStart = new Date(today);
    revenueWindowStart.setDate(revenueWindowStart.getDate() - 4);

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
      const day = new Date(today);
      day.setDate(today.getDate() - offset);
      const dayKey = formatDateKey(day);

      revenueSeries.push({
        label: day.toLocaleDateString('ro-RO', { weekday: 'short' }),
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

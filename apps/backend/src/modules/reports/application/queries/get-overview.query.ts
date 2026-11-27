import type { ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';

export const createGetOverviewQuery = (reportsRepository: ReportsQueryRepositoryPort) => ({
  async execute() {
    const [revenueByZone, fleetUtilization, driverPerformance] = await Promise.all([
      reportsRepository.getRevenueByZone(),
      reportsRepository.getFleetUtilization(),
      reportsRepository.getDriverPerformance(),
    ]);

    return {
      revenueByZone,
      fleetUtilization,
      driverPerformance,
    };
  },
});

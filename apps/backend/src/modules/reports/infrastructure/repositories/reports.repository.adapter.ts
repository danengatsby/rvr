import type { ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';
import { reportsRepository } from '@/repositories/reports.repository';

export const reportsQueryRepositoryAdapter: ReportsQueryRepositoryPort = {
  getDashboardKpis: (startOfDay, nextDay, expiringThreshold) =>
    reportsRepository.getDashboardKpis(startOfDay, nextDay, expiringThreshold),
  getRevenueSeries: (windowStart, nextDay) => reportsRepository.getRevenueSeries(windowStart, nextDay),
  getDriverDailyMetrics: (startOfDay, nextDay) => reportsRepository.getDriverDailyMetrics(startOfDay, nextDay),
  getRevenueByZone: () => reportsRepository.getRevenueByZone(),
  getDriverPerformance: () => reportsRepository.getDriverPerformance(),
  getFleetUtilization: () => reportsRepository.getFleetUtilization(),
};

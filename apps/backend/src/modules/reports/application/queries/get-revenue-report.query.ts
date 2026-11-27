import type { ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';

export const createGetRevenueReportQuery = (reportsRepository: ReportsQueryRepositoryPort) => ({
  execute() {
    return reportsRepository.getRevenueByZone();
  },
});

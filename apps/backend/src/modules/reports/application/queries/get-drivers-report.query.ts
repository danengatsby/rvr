import type { ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';

export const createGetDriversReportQuery = (reportsRepository: ReportsQueryRepositoryPort) => ({
  execute() {
    return reportsRepository.getDriverPerformance();
  },
});

import type { ReportsQueryRepositoryPort } from '@/modules/reports/domain/ports';

export const createGetFleetReportQuery = (reportsRepository: ReportsQueryRepositoryPort) => ({
  execute() {
    return reportsRepository.getFleetUtilization();
  },
});

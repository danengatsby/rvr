import type { ReportsDashboardAssemblerPort } from '@/modules/reports/domain/ports';

export const createGetDashboardSummaryQuery = (assembler: ReportsDashboardAssemblerPort) => ({
  execute() {
    return assembler.buildDashboardSummary();
  },
});

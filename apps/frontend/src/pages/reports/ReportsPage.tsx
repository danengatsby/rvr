import { useQuery } from '@tanstack/react-query';
import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { ExportButton } from '@/features/reports/ExportButton';
import { DriverReport } from '@/features/reports/DriverReport';
import { FleetReport } from '@/features/reports/FleetReport';
import { RevenueReport } from '@/features/reports/RevenueReport';
import { apiService } from '@/services/api';

export const ReportsPage = () => {
  const reportsQuery = useQuery({
    queryKey: ['reports-overview'],
    queryFn: () => apiService.getReportsOverview(),
  });
  const reportsOverview = reportsQuery.data;

  return (
    <AppPageShell actions={<ExportButton />}>
      <AppPageDataState
        isPending={reportsQuery.isPending}
        isError={reportsQuery.isError}
        error={reportsQuery.error}
      >
        <div className="panel-grid-3">
          <RevenueReport data={reportsOverview?.revenueByZone ?? []} />
          <FleetReport data={reportsOverview?.fleetUtilization ?? []} />
          <DriverReport data={reportsOverview?.driverPerformance ?? []} />
        </div>
      </AppPageDataState>
    </AppPageShell>
  );
};

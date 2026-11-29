import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPageSections } from '@/app/router/routeMeta';
import { Card } from '@/components/ui/Card';
import { useDashboardPageData } from '@/features/dashboard/hooks/useDashboardPageData';
import { LiveMap } from '@/features/dashboard/LiveMap';
import { RevenueChart } from '@/features/dashboard/RevenueChart';
import { StatsWidgets } from '@/features/dashboard/StatsWidgets';
import { formatCurrency } from '@/utils/formatters';
import { labelFor, vehicleStatusLabel } from '@/utils/labels';

const dashboardSections = getAppPageSections('dashboard');

export const DashboardPage = () => {
  const dashboardQuery = useDashboardPageData();
  const dashboardData = dashboardQuery.data;

  return (
    <AppPageShell>
      <AppPageDataState
        isPending={dashboardQuery.isPending}
        isError={dashboardQuery.isError}
        error={dashboardQuery.error}
      >
        <>
          <StatsWidgets
            activeRides={dashboardData?.activeRides ?? 0}
            availableDrivers={dashboardData?.availableDrivers ?? 0}
            dailyRevenue={dashboardData?.dailyRevenue ?? 0}
            pendingRequests={dashboardData?.pendingRequests ?? 0}
          />

          <div className="content-grid">
            <div className="stack">
              <LiveMap markers={dashboardData?.liveVehicles ?? []} />
              <RevenueChart data={dashboardData?.revenueSeries ?? []} />
            </div>

            <div className="stack">
              <Card
                title={dashboardSections.topDrivers.title}
                description={dashboardSections.topDrivers.description}
              >
                {dashboardData?.topDrivers.length ? (
                  <div className="stack">
                    {dashboardData.topDrivers.map((driver) => (
                      <div key={driver.id} className="hero-kpi">
                        <strong>{driver.fullName}</strong>
                        <div className="muted">
                          Rating {driver.ratingAvg.toFixed(2)} • {formatCurrency(driver.revenueToday ?? 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">Nu există încă suficient trafic pentru clasamentul șoferilor.</div>
                )}
              </Card>

              <Card
                title={dashboardSections.unavailableVehicles.title}
                description={dashboardSections.unavailableVehicles.description}
              >
                {dashboardData?.unavailableVehicles.length ? (
                  <ul className="list">
                    {dashboardData.unavailableVehicles.map((vehicle) => (
                      <li key={vehicle.id}>
                        {vehicle.plateNumber} • {labelFor(vehicleStatusLabel, vehicle.status)} • revizie {vehicle.revizieExpiry ?? 'neplanificată'}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="empty-state">Toate vehiculele sunt disponibile în acest moment.</div>
                )}
              </Card>

              <Card
                title={dashboardSections.documentAlerts.title}
                description={dashboardSections.documentAlerts.description}
              >
                <div className="hero-kpi">
                  <strong>{dashboardData?.expiringDocuments ?? 0}</strong>
                  <div className="muted">vehicule sau șoferi necesită reînnoire documente</div>
                </div>
              </Card>
            </div>
          </div>
        </>
      </AppPageDataState>
    </AppPageShell>
  );
};

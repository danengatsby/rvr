import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/app/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { apiService } from '@/services/api';

export const SystemHealthPage = () => {
  const systemHealthQuery = useQuery({
    queryKey: ['super-admin-system-health'],
    queryFn: () => apiService.getSystemHealth(),
  });

  return (
    <PageHeader
      title="System health"
      description="Stare globală backend, latențe și volume agregate cross-tenant."
    >
      <Card>
        {systemHealthQuery.isPending ? (
          <div className="empty-state">Se încarcă starea sistemului...</div>
        ) : systemHealthQuery.isError ? (
          <div className="field-error">
            {systemHealthQuery.error instanceof Error ? systemHealthQuery.error.message : 'Nu am putut încărca starea sistemului.'}
          </div>
        ) : systemHealthQuery.data ? (
          <div className="stats-grid">
            <div className="stat-card">
              <span className="muted">Status</span>
              <strong>{systemHealthQuery.data.status}</strong>
            </div>
            <div className="stat-card">
              <span className="muted">DB latency</span>
              <strong>{systemHealthQuery.data.databaseLatencyMs ?? 0} ms</strong>
            </div>
            <div className="stat-card">
              <span className="muted">Redis latency</span>
              <strong>{systemHealthQuery.data.redisLatencyMs ?? 0} ms</strong>
            </div>
            <div className="stat-card">
              <span className="muted">Organizații</span>
              <strong>{systemHealthQuery.data.organizationCount}</strong>
            </div>
            <div className="stat-card">
              <span className="muted">Organizații active</span>
              <strong>{systemHealthQuery.data.activeOrganizationCount}</strong>
            </div>
            <div className="stat-card">
              <span className="muted">Curse totale</span>
              <strong>{systemHealthQuery.data.totalRides}</strong>
            </div>
          </div>
        ) : null}
      </Card>
    </PageHeader>
  );
};

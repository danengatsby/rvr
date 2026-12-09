import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { ExportButton } from '@/features/reports/ExportButton';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import { formatCurrency } from '@/utils/formatters';

const timeFormatter = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' });
const compactCurrencyFormatter = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
  notation: 'compact',
  maximumFractionDigits: 0,
});

const MetricCard = ({
  label,
  value,
  detail,
  marker,
  accent = false,
}: {
  label: string;
  value: string | number;
  detail: string;
  marker: string;
  accent?: boolean;
}) => (
  <article className={`analytics-metric${accent ? ' analytics-metric-accent' : ''}`}>
    <div className="analytics-metric-top">
      <span className="analytics-metric-label">{label}</span>
      <span className="analytics-metric-marker" aria-hidden="true">{marker}</span>
    </div>
    <strong className="analytics-metric-value">{value}</strong>
    <span className="analytics-metric-detail">{detail}</span>
  </article>
);

export const AnalyticsPage = () => {
  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard.summary(),
    queryFn: () => apiService.getDashboardSummary(),
    refetchInterval: 10_000,
  });
  const reportsQuery = useQuery({
    queryKey: ['reports-overview'],
    queryFn: () => apiService.getReportsOverview(),
    staleTime: 5 * 60_000,
  });

  const dashboard = dashboardQuery.data;
  const reports = reportsQuery.data;
  const revenueSeries = dashboard?.revenueSeries ?? [];
  const revenueTotal = revenueSeries.reduce((total, point) => total + point.revenue, 0);
  const revenueAverage = revenueSeries.length ? revenueTotal / revenueSeries.length : 0;
  const topDrivers = (reports?.driverPerformance ?? []).slice(0, 5);
  const topDriverRevenue = topDrivers[0]?.revenue ?? 0;
  const updatedAt = dashboardQuery.dataUpdatedAt ? timeFormatter.format(dashboardQuery.dataUpdatedAt) : null;

  return (
    <div className="analytics-page">
      <AppPageShell actions={<ExportButton />}>
        <AppPageDataState
          isPending={dashboardQuery.isPending || reportsQuery.isPending}
          isError={dashboardQuery.isError || reportsQuery.isError}
          error={dashboardQuery.error ?? reportsQuery.error}
        >
          <div className="analytics-content">
            <div className="analytics-meta-row">
              <span className="analytics-eyebrow">PERFORMANȚA ORGANIZAȚIEI</span>
              <span className="analytics-updated" aria-live="polite">
                <span className="analytics-live-dot" aria-hidden="true" />
                {updatedAt ? `Date actualizate la ${updatedAt}` : 'Date live'}
              </span>
            </div>

            <section className="analytics-metrics" aria-label="Indicatori operaționali">
              <MetricCard
                label="Venit azi"
                value={formatCurrency(dashboard?.dailyRevenue ?? 0)}
                detail="Valoarea curselor create astăzi"
                marker="↗"
                accent
              />
              <MetricCard
                label="Curse active"
                value={dashboard?.activeRides ?? 0}
                detail="În desfășurare acum"
                marker="◉"
              />
              <MetricCard
                label="Șoferi disponibili"
                value={dashboard?.availableDrivers ?? 0}
                detail="Pregătiți pentru alocare"
                marker="✓"
              />
              <MetricCard
                label="Comenzi în așteptare"
                value={dashboard?.pendingRequests ?? 0}
                detail="Necesită alocare"
                marker="◷"
              />
            </section>

            <section className="analytics-chart-grid" aria-label="Tendințe și utilizarea flotei">
              <article className="analytics-card analytics-revenue-card">
                <div className="analytics-card-heading">
                  <div>
                    <p className="analytics-card-overline">VENITURI</p>
                    <h2>Evoluția veniturilor</h2>
                    <p className="analytics-card-caption">Valoarea curselor pe ultimele 5 zile</p>
                  </div>
                  <span className="analytics-period-tag">5 zile</span>
                </div>
                {revenueSeries.length ? (
                  <div className="analytics-chart analytics-revenue-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueSeries} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="analyticsRevenueFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#d97757" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#d97757" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="var(--analytics-grid)" />
                        <XAxis
                          dataKey="label"
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'var(--analytics-muted)', fontSize: 12 }}
                          dy={10}
                        />
                        <YAxis
                          width={52}
                          tickFormatter={(value: number) => compactCurrencyFormatter.format(value)}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'var(--analytics-muted)', fontSize: 11 }}
                        />
                        <Tooltip
                          formatter={(value: number | string) => [formatCurrency(Number(value)), 'Venit']}
                          contentStyle={{
                            border: '1px solid var(--analytics-border)',
                            borderRadius: 12,
                            background: 'var(--analytics-card)',
                            color: 'var(--analytics-text)',
                            boxShadow: '0 12px 32px rgba(35, 28, 22, 0.1)',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#c76d4b"
                          strokeWidth={2.5}
                          fill="url(#analyticsRevenueFill)"
                          activeDot={{ r: 5, fill: '#c76d4b', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="analytics-empty">Nu există încă date pentru perioada selectată.</div>
                )}
                <div className="analytics-chart-footer">
                  <div>
                    <span>Total perioadă</span>
                    <strong>{formatCurrency(revenueTotal)}</strong>
                  </div>
                  <div>
                    <span>Medie zilnică</span>
                    <strong>{formatCurrency(revenueAverage)}</strong>
                  </div>
                </div>
              </article>

              <article className="analytics-card">
                <div className="analytics-card-heading">
                  <div>
                    <p className="analytics-card-overline">FLOTĂ</p>
                    <h2>Utilizarea flotei</h2>
                    <p className="analytics-card-caption">Zile active per vehicul, în ultimele 30 de zile</p>
                  </div>
                  <span className="analytics-period-tag">30 zile</span>
                </div>
                {(reports?.fleetUtilization.length ?? 0) > 0 ? (
                  <div className="analytics-chart analytics-utilization-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reports?.fleetUtilization ?? []}
                        layout="vertical"
                        margin={{ top: 4, right: 14, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid horizontal={false} stroke="var(--analytics-grid)" />
                        <XAxis
                          type="number"
                          domain={[0, 100]}
                          tickFormatter={(value: number) => `${value}%`}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'var(--analytics-muted)', fontSize: 11 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={88}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'var(--analytics-text)', fontSize: 12 }}
                        />
                        <Tooltip
                          formatter={(value: number | string) => [`${Number(value)}%`, 'Utilizare']}
                          contentStyle={{
                            border: '1px solid var(--analytics-border)',
                            borderRadius: 12,
                            background: 'var(--analytics-card)',
                            color: 'var(--analytics-text)',
                          }}
                        />
                        <Bar dataKey="utilization" fill="#7f8f75" radius={[0, 5, 5, 0]} maxBarSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="analytics-empty">Nu există date de utilizare pentru flotă.</div>
                )}
                <p className="analytics-footnote">Procentul arată câte zile a lucrat fiecare vehicul, raportat la 30 de zile.</p>
              </article>
            </section>

            <section className="analytics-lists-grid" aria-label="Performanță pe zone și șoferi">
              <article className="analytics-card">
                <div className="analytics-card-heading">
                  <div>
                    <p className="analytics-card-overline">ZONE TARIFARE</p>
                    <h2>Venituri pe zone</h2>
                    <p className="analytics-card-caption">Distribuția valorii tuturor curselor</p>
                  </div>
                  <span className="analytics-period-tag">Total</span>
                </div>
                {(reports?.revenueByZone.length ?? 0) > 0 ? (
                  <div
                    className="analytics-chart analytics-zone-chart"
                    style={{ height: Math.max(220, (reports?.revenueByZone.length ?? 0) * 38) }}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reports?.revenueByZone ?? []}
                        layout="vertical"
                        margin={{ top: 2, right: 18, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid horizontal={false} stroke="var(--analytics-grid)" />
                        <XAxis
                          type="number"
                          tickFormatter={(value: number) => compactCurrencyFormatter.format(value)}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'var(--analytics-muted)', fontSize: 11 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={104}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'var(--analytics-text)', fontSize: 12 }}
                        />
                        <Tooltip
                          formatter={(value: number | string) => [formatCurrency(Number(value)), 'Venit']}
                          contentStyle={{
                            border: '1px solid var(--analytics-border)',
                            borderRadius: 12,
                            background: 'var(--analytics-card)',
                            color: 'var(--analytics-text)',
                          }}
                        />
                        <Bar dataKey="value" fill="#c87957" radius={[0, 5, 5, 0]} maxBarSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="analytics-empty">Zonele vor apărea aici după înregistrarea curselor.</div>
                )}
              </article>

              <article className="analytics-card analytics-driver-card">
                <div className="analytics-card-heading">
                  <div>
                    <p className="analytics-card-overline">ECHIPĂ</p>
                    <h2>Top șoferi</h2>
                    <p className="analytics-card-caption">Venit din curse finalizate</p>
                  </div>
                  <span className="analytics-period-tag">Total</span>
                </div>
                {topDrivers.length ? (
                  <ol className="analytics-driver-list">
                    {topDrivers.map((driver, index) => {
                      const share = topDriverRevenue > 0 ? (driver.revenue / topDriverRevenue) * 100 : 0;

                      return (
                        <li className="analytics-driver-row" key={`${driver.name}-${index}`}>
                          <span className="analytics-driver-rank">{String(index + 1).padStart(2, '0')}</span>
                          <div className="analytics-driver-main">
                            <div className="analytics-driver-labels">
                              <strong>{driver.name}</strong>
                              <span>{formatCurrency(driver.revenue)}</span>
                            </div>
                            <div className="analytics-driver-track" aria-label={`${Math.round(share)}% din venitul liderului`}>
                              <span style={{ width: `${share}%` }} />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="analytics-empty">Clasamentul se va completa după primele curse finalizate.</div>
                )}
              </article>
            </section>
          </div>
        </AppPageDataState>
      </AppPageShell>
    </div>
  );
};

import type { DispatchOverview } from '@taxi/shared';
import { DispatchMap } from './DispatchMap';
import { countBusyDrivers, dispatchDateTimeFormatter } from './dispatchOverviewUi';
import type { Driver } from '@/types/driver.types';

type LiveDriverMapProps = {
  drivers: Driver[];
  overview?: DispatchOverview;
  hasOverviewError: boolean;
};

export const LiveDriverMap = ({ drivers, overview, hasOverviewError }: LiveDriverMapProps) => {
  const trackedDrivers = drivers.length;
  const availableDrivers = overview?.totals.availableDrivers ?? drivers.filter((driver) => driver.status === 'DISPONIBIL').length;
  const busyDrivers = overview?.totals.busyDrivers ?? countBusyDrivers(drivers);
  const pendingRides = overview?.totals.pendingRides ?? 0;

  return (
    <div className="dispatch-widget-stack dispatch-widget-grid-map">
      <div className="dispatch-overview-metrics dispatch-overview-metrics-triple">
        <article className="metric-card dispatch-overview-metric dispatch-overview-metric-teal">
          <div className="dispatch-overview-metric-label">Șoferi urmăriți live</div>
          <div className="dispatch-overview-metric-value">{trackedDrivers}</div>
          <div className="muted">Toți markerii încărcați în harta operațională</div>
        </article>
        <article className="metric-card dispatch-overview-metric dispatch-overview-metric-green">
          <div className="dispatch-overview-metric-label">Disponibili acum</div>
          <div className="dispatch-overview-metric-value">{availableDrivers}</div>
          <div className="muted">Șoferi gata pentru alocare imediată</div>
        </article>
        <article className="metric-card dispatch-overview-metric dispatch-overview-metric-amber">
          <div className="dispatch-overview-metric-label">Coada de așteptare</div>
          <div className="dispatch-overview-metric-value">{pendingRides}</div>
          <div className="muted">{busyDrivers} șoferi deja ocupați în sistem</div>
        </article>
      </div>

      {hasOverviewError ? (
        <div className="field-error dispatch-overview-inline-error">
          Sumarul nu a putut fi actualizat. Harta arată în continuare pozițiile live ale șoferilor.
        </div>
      ) : null}

      <DispatchMap
        drivers={drivers}
        title="Hartă șoferi live"
        subtitle="Pozițiile și statusurile șoferilor, actualizate în timp real."
      />

      {overview?.demandHotspots.length ? (
        <section className="dispatch-overview-panel">
          <div className="dispatch-overview-panel-head">
            <div>
              <h4>Zone cu cerere mare</h4>
              <div className="muted">Zonele cu cele mai multe curse în așteptare sau active.</div>
            </div>
          </div>
          <div className="dispatch-overview-list">
            {overview.demandHotspots.slice(0, 4).map((hotspot) => (
              <div key={hotspot.zoneName} className="dispatch-overview-item">
                <div className="dispatch-overview-item-main">
                  <strong>{hotspot.zoneName}</strong>
                  <span className="badge badge-amber">{hotspot.attentionScore} scor</span>
                </div>
                <div className="dispatch-overview-item-meta">
                  <span>{hotspot.pendingRides} pending</span>
                  <span>{hotspot.activeRides} active</span>
                  <span>{hotspot.corporatePendingRides} corporate</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {overview ? (
        <div className="muted dispatch-widget-note">
          Actualizat la {dispatchDateTimeFormatter.format(new Date(overview.generatedAt))}
        </div>
      ) : null}
    </div>
  );
};

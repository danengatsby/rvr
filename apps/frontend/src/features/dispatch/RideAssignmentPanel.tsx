import type { DispatchOverview, RideAssignmentRequestedPayload, RideReassignedPayload } from '@taxi/shared';
import { Card } from '@/components/ui/Card';
import { getErrorMessage } from '@/utils/errors';
import {
  dispatchDateTimeFormatter,
  driverStatusLabels,
  formatLastSeen,
  rideAssignmentSourceLabels,
  rideStatusLabels,
} from './dispatchOverviewUi';
import type { Ride } from '@/types/ride.types';

const formatShortId = (value?: string) => (value ? value.slice(-6).toUpperCase() : '—');

const resolveRequestedDriverLabel = (payload: RideAssignmentRequestedPayload, selectedRide?: Ride) => {
  if (selectedRide?.driverId === payload.driverId && selectedRide.driverName) {
    return `${selectedRide.driverName} (${formatShortId(payload.driverId)})`;
  }

  return formatShortId(payload.driverId);
};

const resolveReassignedDriverLabel = (payload: RideReassignedPayload, selectedRide?: Ride) => {
  if (selectedRide?.driverId === payload.newDriverId && selectedRide.driverName) {
    return `${selectedRide.driverName} (${formatShortId(payload.newDriverId)})`;
  }

  return formatShortId(payload.newDriverId);
};

type RideAssignmentPanelProps = {
  overview?: DispatchOverview;
  selectedRide?: Ride;
  isPending: boolean;
  isError: boolean;
  error: unknown;
};

export const RideAssignmentPanel = ({
  overview,
  selectedRide,
  isPending,
  isError,
  error,
}: RideAssignmentPanelProps) => {
  if (isPending && !overview) {
    return (
      <Card title="Ride assignment" description="Șoferii disponibili și indicatorii SLA pentru următoarea decizie de dispatch.">
        <div className="empty-state">Se încarcă datele pentru assignment...</div>
      </Card>
    );
  }

  if (isError && !overview) {
    return (
      <Card title="Ride assignment indisponibil" description="Nu am putut încărca snapshot-ul de assignment.">
        <div className="field-error">{getErrorMessage(error, 'Nu am putut încărca șoferii disponibili pentru assignment.')}</div>
      </Card>
    );
  }

  if (!overview) {
    return null;
  }

  const assignmentRationale = selectedRide ? overview.assignmentRationaleByRideId[selectedRide.id] : undefined;
  const latestAssignmentRequested = assignmentRationale?.latestAssignmentRequested;
  const latestReassignment = assignmentRationale?.latestReassignment;

  return (
    <Card
      title="Ride assignment"
      description="Contextul operațional pentru selecția șoferului și monitorizarea SLA-urilor până la pickup."
      actions={<span className="muted">Actualizat {dispatchDateTimeFormatter.format(new Date(overview.generatedAt))}</span>}
    >
      <div className="dispatch-overview-metrics dispatch-overview-metrics-compact">
        <article className="metric-card dispatch-overview-metric dispatch-overview-metric-green">
          <div className="dispatch-overview-metric-label">Șoferi disponibili</div>
          <div className="dispatch-overview-metric-value">{overview.totals.availableDrivers}</div>
          <div className="muted">Eligibili acum pentru alocare sau reasignare</div>
        </article>
        <article className="metric-card dispatch-overview-metric dispatch-overview-metric-teal">
          <div className="dispatch-overview-metric-label">Șoferi ocupați</div>
          <div className="dispatch-overview-metric-value">{overview.totals.busyDrivers}</div>
          <div className="muted">În răspuns, în drum sau deja în cursă</div>
        </article>
      </div>

      {isError ? (
        <div className="field-error dispatch-overview-inline-error">
          Ultima reîmprospătare a assignment-ului a eșuat. Afișăm ultima versiune disponibilă.
        </div>
      ) : null}

      {selectedRide ? (
        <section className="hero-kpi dispatch-overview-panel">
          <div className="dispatch-overview-panel-head">
            <div>
              <h4>Cursă selectată</h4>
              <div className="muted">Contextul curent pentru reasignare sau monitorizare manuală.</div>
            </div>
            <span className="badge badge-blue">{rideStatusLabels[selectedRide.status]}</span>
          </div>
          <div className="dispatch-overview-item">
            <div className="dispatch-overview-item-main">
              <strong>{selectedRide.pickupAddress}</strong>
              <span className="mono">{selectedRide.id.slice(-6).toUpperCase()}</span>
            </div>
            <div className="dispatch-overview-item-meta">
              <span>{selectedRide.dropoffAddress}</span>
              <span>{selectedRide.driverName ?? 'Fără șofer asignat'}</span>
            </div>
          </div>
          {latestAssignmentRequested ? (
            <div className="dispatch-rationale-block">
              <div className="dispatch-overview-panel-head">
                <div>
                  <h4>Ultimul rationale persistat</h4>
                  <div className="muted">Payload-ul curent din `ride.assignment-requested` pentru această cursă.</div>
                </div>
                <span className="badge badge-blue">{rideAssignmentSourceLabels[latestAssignmentRequested.source]}</span>
              </div>
              <div className="dispatch-rationale-grid">
                <div className="dispatch-rationale-detail">
                  <span>Șofer țintă</span>
                  <strong>{resolveRequestedDriverLabel(latestAssignmentRequested, selectedRide)}</strong>
                </div>
                <div className="dispatch-rationale-detail">
                  <span>Vehicul țintă</span>
                  <strong>{formatShortId(latestAssignmentRequested.vehicleId)}</strong>
                </div>
                <div className="dispatch-rationale-detail">
                  <span>Cerut de</span>
                  <strong>{latestAssignmentRequested.requestedByUserId ? formatShortId(latestAssignmentRequested.requestedByUserId) : 'Sistem'}</strong>
                </div>
                <div className="dispatch-rationale-detail">
                  <span>Șofer anterior</span>
                  <strong>{formatShortId(latestAssignmentRequested.previousDriverId)}</strong>
                </div>
                <div className="dispatch-rationale-detail dispatch-rationale-detail-wide">
                  <span>Motiv</span>
                  <strong>{latestAssignmentRequested.reason ?? 'Fără motiv explicit persistat'}</strong>
                </div>
              </div>
              {latestAssignmentRequested.score ? (
                <div className="dispatch-rationale-score-grid">
                  <div className="dispatch-rationale-score-card">
                    <span>Scor total</span>
                    <strong>{latestAssignmentRequested.score.total.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Proximitate</span>
                    <strong>{latestAssignmentRequested.score.proximity.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Distanță</span>
                    <strong>{latestAssignmentRequested.score.distanceKm.toFixed(1)} km</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>ETA pickup</span>
                    <strong>{latestAssignmentRequested.score.etaMin} min</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Scor ETA</span>
                    <strong>{latestAssignmentRequested.score.eta.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Freshness</span>
                    <strong>{latestAssignmentRequested.score.freshness.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Rating</span>
                    <strong>{latestAssignmentRequested.score.rating.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Experiență</span>
                    <strong>{latestAssignmentRequested.score.experience.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Profit pickup</span>
                    <strong>{latestAssignmentRequested.score.profitability.toFixed(1)}</strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Tură activă</span>
                    <strong>
                      {latestAssignmentRequested.score.hasActiveShift
                        ? `Da (+${latestAssignmentRequested.score.activeShift.toFixed(0)})`
                        : 'Nu'}
                    </strong>
                  </div>
                  <div className="dispatch-rationale-score-card">
                    <span>Prioritate corporate</span>
                    <strong>
                      {latestAssignmentRequested.score.corporatePriority > 0
                        ? `Da (+${latestAssignmentRequested.score.corporatePriority.toFixed(0)})`
                        : 'Nu'}
                    </strong>
                  </div>
                </div>
              ) : null}
              {latestReassignment ? (
                <div className="dispatch-rationale-reassignment">
                  <div className="dispatch-rationale-detail">
                    <span>Ultima reasignare</span>
                    <strong>
                      {formatShortId(latestReassignment.previousDriverId)} →{' '}
                      {resolveReassignedDriverLabel(latestReassignment, selectedRide)}
                    </strong>
                  </div>
                  <div className="dispatch-rationale-detail">
                    <span>Motiv reasignare</span>
                    <strong>{latestReassignment.reason ?? 'Fără motiv explicit persistat'}</strong>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="muted">Nu există încă un payload de assignment persistat pentru cursa selectată.</div>
          )}
        </section>
      ) : (
        <div className="empty-state">Selectează o cursă din tabel sau din queue pentru a vedea contextul de assignment.</div>
      )}

      <section className="dispatch-overview-panel">
        <div className="dispatch-overview-panel-head">
          <div>
            <h4>SLA de urmărit</h4>
            <div className="muted">Aceste valori ar trebui să dicteze escaladările operaționale.</div>
          </div>
        </div>
        <div className="dispatch-overview-stats">
          <div className="dispatch-overview-stat-row">
            <span>Pending peste 5 minute</span>
            <strong>{overview.sla.pendingOver5Minutes}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>Pending peste 10 minute</span>
            <strong>{overview.sla.pendingOver10Minutes}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>Asignate, pickup în așteptare</span>
            <strong>{overview.sla.assignedAwaitingPickup}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>Șofer în drum spre client</span>
            <strong>{overview.sla.driverEnRoute}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>Asignate peste 10 minute</span>
            <strong>{overview.sla.assignedOver10Minutes}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>În drum peste 15 minute</span>
            <strong>{overview.sla.driverEnRouteOver15Minutes}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>Corporate în așteptare</span>
            <strong>{overview.sla.corporatePendingRides}</strong>
          </div>
          <div className="dispatch-overview-stat-row">
            <span>Corporate peste 5 minute</span>
            <strong>{overview.sla.corporateOver5Minutes}</strong>
          </div>
        </div>
      </section>

      <section className="dispatch-overview-panel">
        <div className="dispatch-overview-panel-head">
          <div>
            <h4>Top șoferi disponibili</h4>
            <div className="muted">Ordonare după ultima activitate, utilă pentru assignment-ul manual.</div>
          </div>
          <span className="badge badge-green">{overview.availableDrivers.length}</span>
        </div>

        {overview.availableDrivers.length ? (
          <div className="dispatch-overview-list">
            {overview.availableDrivers.slice(0, 5).map((driver) => (
              <div key={driver.id} className="dispatch-overview-item">
                <div className="dispatch-overview-item-main">
                  <strong>{driver.fullName}</strong>
                  <span className="badge badge-green">{driverStatusLabels[driver.status]}</span>
                </div>
                <div className="dispatch-overview-item-meta">
                  <span>{driver.currentVehiclePlate ?? 'Fără vehicul alocat'}</span>
                  <span>{formatLastSeen(driver.lastSeenAt)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="muted">Nu există șoferi disponibili pentru assignment.</div>
        )}
      </section>
    </Card>
  );
};

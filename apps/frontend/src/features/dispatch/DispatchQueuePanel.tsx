import type { DispatchOverview } from '@taxi/shared';
import { Card } from '@/components/ui/Card';
import { formatCurrency } from '@/utils/formatters';
import { getErrorMessage } from '@/utils/errors';
import { dispatchDateTimeFormatter, getElapsedMinutes, getRideAssignmentListSummary, rideStatusLabels } from './dispatchOverviewUi';

type DispatchQueuePanelProps = {
  overview?: DispatchOverview;
  rides?: DispatchOverview['pendingRides'];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  selectedRideId?: string;
  onSelectRide?: (rideId: string) => void;
  emptyStateMessage?: string;
};

export const DispatchQueuePanel = ({
  overview,
  rides,
  isPending,
  isError,
  error,
  selectedRideId,
  onSelectRide,
  emptyStateMessage,
}: DispatchQueuePanelProps) => {
  if (isPending && !overview) {
    return (
      <Card title="Dispatch queue" description="Primele curse care cer intervenție, asignare sau follow-up din partea dispecerului.">
        <div className="empty-state">Se încarcă coada de dispatch...</div>
      </Card>
    );
  }

  if (isError && !overview) {
    return (
      <Card title="Dispatch queue indisponibil" description="Nu am putut încărca snapshot-ul pentru coada de curse.">
        <div className="field-error">{getErrorMessage(error, 'Nu am putut încărca lista de curse pending.')}</div>
      </Card>
    );
  }

  if (!overview) {
    return null;
  }

  const visibleRides = rides ?? overview.pendingRides;

  return (
    <Card
      title="Dispatch queue"
      description="Coada pending ordonată după vechime, pentru ca dispecerul să vadă imediat ce trebuie tratat primul."
      actions={<span className="muted">Actualizat {dispatchDateTimeFormatter.format(new Date(overview.generatedAt))}</span>}
    >
      <div className="dispatch-overview-metrics dispatch-overview-metrics-triple">
        <article className="metric-card dispatch-overview-metric dispatch-overview-metric-amber">
          <div className="dispatch-overview-metric-label">Curse pending</div>
          <div className="dispatch-overview-metric-value">{overview.totals.pendingRides}</div>
          <div className="muted">Curse care așteaptă o decizie operațională</div>
        </article>
        <article
          className={`metric-card dispatch-overview-metric ${
            overview.sla.oldestPendingRideMinutes >= 10
              ? 'dispatch-overview-metric-red'
              : 'dispatch-overview-metric-blue'
          }`.trim()}
        >
          <div className="dispatch-overview-metric-label">Cea mai veche cursă</div>
          <div className="dispatch-overview-metric-value">{overview.sla.oldestPendingRideMinutes} min</div>
          <div className="muted">{overview.sla.pendingOver5Minutes} curse au depășit pragul de 5 minute</div>
        </article>
        <article
          className={`metric-card dispatch-overview-metric ${
            overview.sla.corporateOver5Minutes > 0 ? 'dispatch-overview-metric-red' : 'dispatch-overview-metric-teal'
          }`.trim()}
        >
          <div className="dispatch-overview-metric-label">Corporate prioritare</div>
          <div className="dispatch-overview-metric-value">{overview.sla.corporatePendingRides}</div>
          <div className="muted">{overview.sla.corporateOver5Minutes} au depășit pragul de 5 minute</div>
        </article>
      </div>

      {isError ? (
        <div className="field-error dispatch-overview-inline-error">
          Ultima reîmprospătare a queue-ului a eșuat. Afișăm ultima versiune disponibilă.
        </div>
      ) : null}

      {visibleRides.length ? (
        <div className="dispatch-overview-list">
          {visibleRides.slice(0, 6).map((ride) => {
            const assignmentSummary = getRideAssignmentListSummary(overview.assignmentRationaleByRideId[ride.id]);

            return (
              <button
                key={ride.id}
                type="button"
                className={`dispatch-overview-item dispatch-overview-item-button ${
                  selectedRideId === ride.id ? 'dispatch-overview-item-selected' : ''
                }`.trim()}
                onClick={() => onSelectRide?.(ride.id)}
              >
                <div className="dispatch-overview-item-main">
                  <strong>{ride.pickupAddress}</strong>
                  <div className="action-buttons">
                    {ride.corporateAccountId ? <span className="badge badge-blue">Corporate</span> : null}
                    <span className="badge badge-amber">{getElapsedMinutes(ride.createdAt)} min</span>
                  </div>
                </div>
                <div className="dispatch-overview-item-meta">
                  <span>{ride.dropoffAddress}</span>
                  <span>{rideStatusLabels[ride.status]}</span>
                </div>
                <div className="dispatch-overview-item-meta">
                  <span>{formatCurrency(ride.price)}</span>
                  <span className="mono">{ride.id.slice(-6).toUpperCase()}</span>
                </div>
                {assignmentSummary ? (
                  <div className="dispatch-rationale-inline">
                    <span className={`badge badge-${assignmentSummary.tone}`}>{assignmentSummary.tag}</span>
                    <div className="dispatch-rationale-inline-text">
                      <strong>{assignmentSummary.title}</strong>
                      <span>{assignmentSummary.detail}</span>
                    </div>
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">{emptyStateMessage ?? 'Nu există curse pending în acest moment.'}</div>
      )}
    </Card>
  );
};

import { useQuery } from '@tanstack/react-query';
import type { RideHistoryEntry } from '@taxi/shared';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import { getErrorMessage } from '@/utils/errors';

const HISTORY_ENTRY_COLORS: Record<RideHistoryEntry['type'], string> = {
  CREATED: 'blue',
  ASSIGNED: 'teal',
  REASSIGNED: 'amber',
  STARTED: 'green',
  COMPLETED: 'green',
  CANCELLED: 'red',
};

const historyDateFormatter = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

type RideHistoryDrawerProps = {
  rideId: string;
  onClose: () => void;
};

export const RideHistoryDrawer = ({ rideId, onClose }: RideHistoryDrawerProps) => {
  const rideHistoryQuery = useQuery({
    queryKey: queryKeys.rides.history(rideId),
    queryFn: () => apiService.getRideHistory(rideId),
  });

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="ride-history-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Istoric cursă"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="ride-history-drawer-header">
          <div>
            <h3>Istoric cursă</h3>
            <p className="muted">Cursa {rideId.slice(-6).toUpperCase()}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="ride-history-drawer-body">
          {rideHistoryQuery.isPending ? <div className="empty-state">Se încarcă timeline-ul cursei...</div> : null}
          {rideHistoryQuery.isError ? (
            <div className="field-error">{getErrorMessage(rideHistoryQuery.error, 'Nu am putut încărca istoricul cursei.')}</div>
          ) : null}
          {!rideHistoryQuery.isPending && !rideHistoryQuery.isError && !(rideHistoryQuery.data ?? []).length ? (
            <div className="empty-state">Nu există încă evenimente înregistrate pentru această cursă.</div>
          ) : null}
          {!rideHistoryQuery.isPending && !rideHistoryQuery.isError && (rideHistoryQuery.data ?? []).length ? (
            <ol className="ride-history-timeline">
              {(rideHistoryQuery.data ?? []).map((entry) => (
                <li key={entry.id} className="ride-history-entry">
                  <span className={`ride-history-dot ride-history-dot-${HISTORY_ENTRY_COLORS[entry.type]}`} aria-hidden="true" />
                  <div className="ride-history-content">
                    <div className="ride-history-entry-head">
                      <strong>{entry.title}</strong>
                      <span className="muted">{historyDateFormatter.format(new Date(entry.createdAt))}</span>
                    </div>
                    {entry.description ? <p>{entry.description}</p> : null}
                    {entry.actorEmail ? <span className="muted">Operator: {entry.actorEmail}</span> : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </aside>
    </div>
  );
};

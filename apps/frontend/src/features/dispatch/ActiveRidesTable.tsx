import { useState } from 'react';
import type { DispatchOverview } from '@taxi/shared';
import { DataTable, createColumnHelper } from '@/components/shared/DataTable';
import type { Ride } from '@/types/ride.types';
import { getErrorMessage } from '@/utils/errors';
import { getRideAssignmentListSummary, getRideStatusLabel } from './dispatchOverviewUi';
import { CancelModal } from './CancelModal';
import { ReassignModal } from './ReassignModal';
import type { useActiveRides } from '@/hooks/useActiveRides';

const STATUS_LABELS: Record<Ride['status'], { label: string; color: string }> = {
  PENDING: { label: 'În așteptare', color: 'amber' },
  ASSIGNED: { label: 'Asignată', color: 'blue' },
  DRIVER_ON_WAY: { label: 'Șofer în drum', color: 'teal' },
  IN_PROGRESS: { label: 'În cursă', color: 'green' },
  COMPLETED: { label: 'Finalizată', color: 'green' },
  CANCELLED: { label: 'Anulată', color: 'red' },
};

type ActiveRidesState = ReturnType<typeof useActiveRides>;

type ActiveRidesTableProps = {
  ridesState: ActiveRidesState;
  rides?: Ride[];
  assignmentRationaleByRideId?: DispatchOverview['assignmentRationaleByRideId'];
  selectedRideId?: string;
  onSelectRide?: (rideId: string) => void;
  onOpenHistory?: (rideId: string) => void;
  emptyStateMessage?: string;
};

const columnHelper = createColumnHelper<Ride>();

export const ActiveRidesTable = ({
  ridesState,
  rides,
  assignmentRationaleByRideId,
  selectedRideId,
  onSelectRide,
  onOpenHistory,
  emptyStateMessage,
}: ActiveRidesTableProps) => {
  const { data: allRides = [], reassign, cancel, isPending, isError, error } = ridesState;
  const [reassignTarget, setReassignTarget] = useState<Ride | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Ride | null>(null);
  const visibleRides = rides ?? allRides;
  const mutationErrorMessage =
    (reassign.isError && getErrorMessage(reassign.error, 'Nu am putut reasigna cursa.')) ||
    (cancel.isError && getErrorMessage(cancel.error, 'Nu am putut anula cursa.')) ||
    null;

  if (isPending) {
    return <div className="empty-state">Se încarcă lista de curse active...</div>;
  }

  if (isError) {
    return <div className="field-error">{getErrorMessage(error, 'Nu am putut încărca cursele active.')}</div>;
  }

  if (!visibleRides.length) {
    return <div className="empty-state">{emptyStateMessage ?? 'Nu există curse pending sau active în acest moment.'}</div>;
  }

  const columns = [
    columnHelper.accessor('id', {
      header: 'ID',
      cell: (info) => <span className="mono">{info.getValue().slice(-6).toUpperCase()}</span>,
    }),
    columnHelper.accessor('pickupAddress', {
      header: 'Pickup',
      cell: (info) => <span className="address">{info.getValue()}</span>,
    }),
    columnHelper.accessor('dropoffAddress', {
      header: 'Destinație',
      cell: (info) => <span className="address">{info.getValue()}</span>,
    }),
    columnHelper.accessor('driverName', {
      header: 'Șofer',
      cell: (info) => info.getValue() ?? <span className="muted">Neasignată</span>,
    }),
    columnHelper.accessor('vehiclePlate', {
      header: 'Vehicul',
      cell: (info) => info.getValue() ?? '—',
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      cell: (info) => {
        const ride = info.row.original;
        const baseStatus = STATUS_LABELS[info.getValue()];
        // Amber: the client is being waited for, which dispatchers may need to follow up on.
        const status =
          ride.status === 'DRIVER_ON_WAY' && ride.arrivedAt
            ? { label: getRideStatusLabel(ride), color: 'amber' }
            : baseStatus;
        const assignmentSummary = getRideAssignmentListSummary(assignmentRationaleByRideId?.[ride.id]);

        return (
          <div className="ride-status-cell">
            <span className={`badge badge-${status.color}`}>{status.label}</span>
            {assignmentSummary ? (
              <div className="dispatch-rationale-inline dispatch-rationale-inline-compact">
                <span className={`badge badge-${assignmentSummary.tone}`}>{assignmentSummary.tag}</span>
                <div className="dispatch-rationale-inline-text">
                  <strong>{assignmentSummary.title}</strong>
                  <span>{assignmentSummary.detail}</span>
                </div>
              </div>
            ) : null}
          </div>
        );
      },
    }),
    columnHelper.accessor('price', {
      header: 'Tarif',
      cell: (info) => `${info.getValue().toFixed(2)} RON`,
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Acțiuni',
      cell: (info) => {
        const ride = info.row.original;
        const canReassign = ride.status === 'ASSIGNED' || ride.status === 'DRIVER_ON_WAY';
        const canCancel = ride.status !== 'COMPLETED' && ride.status !== 'CANCELLED';

        return (
          <div className="action-buttons">
            {canReassign ? (
              <button
                type="button"
                className="btn-sm btn-outline"
                onClick={(event) => {
                  event.stopPropagation();
                  setReassignTarget(ride);
                }}
              >
                Reasignează
              </button>
            ) : null}
            {canCancel ? (
              <button
                type="button"
                className="btn-sm btn-danger-outline"
                onClick={(event) => {
                  event.stopPropagation();
                  setCancelTarget(ride);
                }}
              >
                Anulează
              </button>
            ) : null}
            <button
              type="button"
              className="btn-sm btn-outline"
              onClick={(event) => {
                event.stopPropagation();
                onOpenHistory?.(ride.id);
              }}
            >
              Istoric
            </button>
          </div>
        );
      },
    }),
  ];

  return (
    <>
      <DataTable
        data={visibleRides}
        columns={columns}
        onRowClick={(ride) => onSelectRide?.(ride.id)}
        rowClassName={(ride) => (selectedRideId === ride.id ? 'ride-table-row-active' : '')}
        virtualized
        maxBodyHeight={640}
        rowHeight={96}
      />

      {mutationErrorMessage ? <div className="field-error">{mutationErrorMessage}</div> : null}

      {reassignTarget ? (
        <ReassignModal
          ride={reassignTarget}
          onConfirm={(driverId, reason) => {
            reassign.mutate({ rideId: reassignTarget.id, driverId, reason });
            setReassignTarget(null);
          }}
          onClose={() => setReassignTarget(null)}
          isLoading={reassign.isPending}
        />
      ) : null}

      {cancelTarget ? (
        <CancelModal
          ride={cancelTarget}
          onConfirm={({ reason, notes }) => {
            cancel.mutate({ rideId: cancelTarget.id, reason, notes });
            setCancelTarget(null);
          }}
          onClose={() => setCancelTarget(null)}
          isLoading={cancel.isPending}
        />
      ) : null}
    </>
  );
};

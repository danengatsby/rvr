import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import type { PublicRideTrackingState, Ride } from '@taxi/shared';
import { buildDocumentTitle, getPublicRouteMeta } from '@/app/router/routeMeta';
import { Card } from '@/components/ui/Card';
import { TrackingMap } from '@/features/tracking/TrackingMap';
import { publicTrackingCopy } from '@/features/tracking/trackingUi';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { apiService } from '@/services/api';
import { createTrackingSocket } from '@/services/socket';
import { getErrorMessage } from '@/utils/errors';
import { formatCurrency, formatDate, formatDistance } from '@/utils/formatters';

const statusLabels: Record<Ride['status'], string> = {
  PENDING: 'În așteptare',
  ASSIGNED: 'Asignată',
  DRIVER_ON_WAY: 'Șofer în drum',
  IN_PROGRESS: 'În desfășurare',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
};

export const TrackingPage = () => {
  const { token = '' } = useParams();
  const [trackingState, setTrackingState] = useState<PublicRideTrackingState | null>(null);
  const [invalidTracking, setInvalidTracking] = useState(false);
  useDocumentTitle(buildDocumentTitle(getPublicRouteMeta('tracking').title));

  const initialQuery = useQuery({
    queryKey: ['tracking', token, 'initial'],
    queryFn: () => apiService.getPublicTrackingState(token),
    enabled: token.length > 0,
    retry: false,
  });

  const statusQuery = useQuery({
    queryKey: ['tracking', token, 'status'],
    queryFn: () => apiService.getPublicTrackingStatus(token),
    enabled: token.length > 0 && !invalidTracking,
    refetchInterval: 15_000,
    retry: false,
  });

  useEffect(() => {
    if (initialQuery.data) {
      setTrackingState(initialQuery.data);
    }
  }, [initialQuery.data]);

  useEffect(() => {
    if (statusQuery.data) {
      setTrackingState(statusQuery.data);
    }
  }, [statusQuery.data]);

  useEffect(() => {
    if (!token || invalidTracking) {
      return;
    }

    const socket = createTrackingSocket();

    const handleConnect = () => {
      socket.emit('join:tracking', { token });
    };

    const handleState = (nextState: PublicRideTrackingState) => {
      setTrackingState(nextState);
      setInvalidTracking(false);
    };

    const handleRideUpdated = (ride: Ride) => {
      setTrackingState((currentState) => (currentState ? { ...currentState, ride } : currentState));
    };

    const handleDriverLocation = (payload: { lat: number; lng: number; heading?: number }) => {
      setTrackingState((currentState) =>
        currentState
          ? {
              ...currentState,
              lastLocation: {
                lat: payload.lat,
                lng: payload.lng,
                heading: payload.heading,
                recordedAt: new Date().toISOString(),
              },
            }
          : currentState
      );
    };

    const handleRideCancelled = (payload: { reason: Ride['cancelReason'] }) => {
      setTrackingState((currentState) =>
        currentState
          ? {
              ...currentState,
              ride: {
                ...currentState.ride,
                status: 'CANCELLED',
                cancelReason: payload.reason,
                cancelledAt: new Date().toISOString(),
              },
            }
          : currentState
      );
    };

    const handleInvalid = () => {
      setInvalidTracking(true);
    };

    socket.on('connect', handleConnect);
    socket.on('tracking:state', handleState);
    socket.on('ride:updated', handleRideUpdated);
    socket.on('driver:location', handleDriverLocation);
    socket.on('ride:cancelled', handleRideCancelled);
    socket.on('tracking:invalid', handleInvalid);

    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('tracking:state', handleState);
      socket.off('ride:updated', handleRideUpdated);
      socket.off('driver:location', handleDriverLocation);
      socket.off('ride:cancelled', handleRideCancelled);
      socket.off('tracking:invalid', handleInvalid);
      socket.close();
    };
  }, [invalidTracking, token]);

  if (!token) {
    return <div className="empty-state">Linkul public de tracking este incomplet.</div>;
  }

  if (invalidTracking) {
    return (
      <section className="tracking-page-shell">
        <Card title={publicTrackingCopy.unavailableTitle} description={publicTrackingCopy.expiredDescription}>
          <div className="field-error">{publicTrackingCopy.expiredMessage}</div>
        </Card>
      </section>
    );
  }

  if (initialQuery.isPending && !trackingState) {
    return <div className="empty-state">{publicTrackingCopy.loading}</div>;
  }

  if (initialQuery.isError && !trackingState) {
    return (
      <section className="tracking-page-shell">
        <Card title={publicTrackingCopy.unavailableTitle} description={publicTrackingCopy.fetchErrorDescription}>
          <div className="field-error">{getErrorMessage(initialQuery.error, 'Nu am putut încărca tracking-ul cursei.')}</div>
        </Card>
      </section>
    );
  }

  if (!trackingState) {
    return <div className="empty-state">{publicTrackingCopy.emptyState}</div>;
  }

  return (
    <section className="tracking-page-shell">
      <div className="tracking-hero">
        <div>
          <p className="tracking-kicker">{publicTrackingCopy.title}</p>
          <h1>{statusLabels[trackingState.ride.status] ?? trackingState.ride.status}</h1>
          <p className="muted">
            {trackingState.ride.pickupAddress} → {trackingState.ride.dropoffAddress}
          </p>
        </div>
        <div className="tracking-status-chip">{trackingState.driver?.fullName ?? 'Șofer în curs de alocare'}</div>
      </div>

      <div className="tracking-layout">
        <TrackingMap trackingState={trackingState} />

        <div className="stack">
          <Card title={publicTrackingCopy.detailsCardTitle} description={publicTrackingCopy.detailsCardDescription}>
            <div className="panel-grid-2">
              <div>
                <strong>Status</strong>
                <div className="muted">{statusLabels[trackingState.ride.status] ?? trackingState.ride.status}</div>
              </div>
              <div>
                <strong>Șofer</strong>
                <div className="muted">{trackingState.driver?.fullName ?? 'Nealocat încă'}</div>
              </div>
              <div>
                <strong>Vehicul</strong>
                <div className="muted">{trackingState.driver?.vehiclePlate ?? 'Se alocă'}</div>
              </div>
              <div>
                <strong>Tarif estimat</strong>
                <div className="muted">{formatCurrency(trackingState.ride.price)}</div>
              </div>
              <div>
                <strong>Distanță</strong>
                <div className="muted">{formatDistance(trackingState.ride.distanceKm)}</div>
              </div>
              <div>
                <strong>Creată la</strong>
                <div className="muted">{formatDate(trackingState.ride.createdAt)}</div>
              </div>
            </div>
          </Card>

          <Card
            title={publicTrackingCopy.liveLocationCardTitle}
            description={publicTrackingCopy.liveLocationCardDescription}
          >
            {trackingState.lastLocation ? (
              <div className="stack">
                <div className="tracking-live-coordinate">
                  <strong>Lat</strong>
                  <span>{trackingState.lastLocation.lat.toFixed(5)}</span>
                </div>
                <div className="tracking-live-coordinate">
                  <strong>Lng</strong>
                  <span>{trackingState.lastLocation.lng.toFixed(5)}</span>
                </div>
                <div className="tracking-live-coordinate">
                  <strong>Actualizat</strong>
                  <span>
                    {trackingState.lastLocation.recordedAt
                      ? new Date(trackingState.lastLocation.recordedAt).toLocaleString('ro-RO')
                      : 'Tocmai acum'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="empty-state">Poziția live va apărea imediat ce șoferul trimite prima coordonată.</div>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
};

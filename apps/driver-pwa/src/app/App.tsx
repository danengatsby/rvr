import { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DriverRecord, NotificationRecord } from '@taxi/shared';
import { registerSW } from 'virtual:pwa-register';
import { OfflineBanner } from '@/features/OfflineBanner';
import { RideChat } from '@/features/ride/RideChat';
import { RideDetails } from '@/features/ride/RideDetails';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { useAuth } from '@/hooks/useAuth';
import { useDriverRealtime } from '@/hooks/useDriverRealtime';
import { useGPSBuffer } from '@/hooks/useGPSBuffer';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import type { DriverSwMessage } from '@/pwa/constants';
import { syncDriverServiceWorkerAccessToken } from '@/pwa/service-worker';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

const queryClient = new QueryClient();

type ActiveRideResponse = Awaited<ReturnType<typeof apiService.getActiveRide>>;
type NetworkStatusState = ReturnType<typeof useNetworkStatus>;

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: 2,
  }).format(value);

const formatStatusLabel = (status: DriverRecord['status']) => {
  switch (status) {
    case 'DISPONIBIL':
      return 'Online';
    case 'PENDING_RESPONSE':
      return 'Ofertă în așteptare';
    case 'DRIVER_ON_WAY':
      return 'Spre client';
    case 'IN_CURSA':
      return 'În cursă';
    case 'OFFLINE':
      return 'Offline';
    case 'SUSPENDAT':
      return 'Suspendat';
    default:
      return status;
  }
};

const DriverWorkspace = ({ networkStatus }: { networkStatus: NetworkStatusState }) => {
  const queryClient = useQueryClient();
  const { user, logout, isLoggingOut, accessToken } = useAuth();
  const [availabilityPending, setAvailabilityPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const pushNotifications = usePushNotifications(accessToken);

  const driverQuery = useQuery({
    queryKey: ['driver-profile'],
    queryFn: () => apiService.getDriverProfile(),
  });
  const activeRideQuery = useQuery({
    queryKey: ['driver-active-ride'],
    queryFn: () => apiService.getActiveRide(),
    refetchInterval: 15000,
  });

  const notificationHandler = useMemo(
    () => (notification: NotificationRecord) => {
      if (notification.type.startsWith('ride.')) {
        void queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] });
        void queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
      }
    },
    [queryClient]
  );

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const handleServiceWorkerMessage = (event: MessageEvent<DriverSwMessage>) => {
      if (event.data?.type !== 'DRIVER_SW_SYNC_FAILED') return;
      setActionError(event.data.message);
      void queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] });
      void queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
    };

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
  }, [queryClient]);

  const realtime = useDriverRealtime({
    accessToken,
    onNotification: notificationHandler,
  });

  const gpsBuffer = useGPSBuffer({
    enabled: Boolean(accessToken && driverQuery.data && driverQuery.data.status !== 'OFFLINE'),
    isOnline: networkStatus.isOnline,
    wasOffline: networkStatus.wasOffline,
  });

  const activeRide = activeRideQuery.data?.ride ?? null;
  const offerExpiresAt = activeRideQuery.data?.offerExpiresAt;
  const [countdownNow, setCountdownNow] = useState(Date.now());

  useEffect(() => {
    if (!offerExpiresAt) {
      return;
    }

    const timer = window.setInterval(() => {
      setCountdownNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [offerExpiresAt]);

  const arrivedAt = activeRide?.status === 'DRIVER_ON_WAY' ? activeRide.arrivedAt : undefined;
  const [waitingNow, setWaitingNow] = useState(Date.now());

  useEffect(() => {
    if (!arrivedAt) {
      return;
    }

    setWaitingNow(Date.now());
    const timer = window.setInterval(() => setWaitingNow(Date.now()), 30_000);

    return () => {
      window.clearInterval(timer);
    };
  }, [arrivedAt]);

  const acceptMutation = useMutation({
    mutationFn: () => apiService.acceptRide(activeRide!.id),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] }),
        queryClient.invalidateQueries({ queryKey: ['driver-profile'] }),
      ]);
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Nu am putut accepta cursa.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () => apiService.rejectRide(activeRide!.id),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] }),
        queryClient.invalidateQueries({ queryKey: ['driver-profile'] }),
      ]);
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Nu am putut respinge cursa.');
    },
  });

  const arrivedMutation = useMutation({
    mutationFn: () => apiService.markArrived(activeRide!.id),
    onSuccess: async () => {
      setActionError('');
      await queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] });
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Nu am putut anunța sosirea.');
    },
  });

  const startMutation = useMutation({
    mutationFn: () => apiService.startRide(activeRide!.id),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] }),
        queryClient.invalidateQueries({ queryKey: ['driver-profile'] }),
      ]);
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Nu am putut porni cursa.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: () => apiService.completeRide(activeRide!.id),
    onSuccess: async () => {
      setActionError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['driver-active-ride'] }),
        queryClient.invalidateQueries({ queryKey: ['driver-profile'] }),
      ]);
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Nu am putut finaliza cursa.');
    },
  });

  const remainingOfferSeconds = offerExpiresAt
    ? Math.max(0, Math.ceil((new Date(offerExpiresAt).getTime() - countdownNow) / 1000))
    : 0;
  const waitingMinutes = arrivedAt ? Math.max(0, Math.floor((waitingNow - new Date(arrivedAt).getTime()) / 60_000)) : 0;

  const driver = driverQuery.data;

  if (driverQuery.isLoading || activeRideQuery.isLoading || !driver) {
    return (
      <main className="app-shell">
        <section className="panel">
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <span className="eyebrow">Tura curentă</span>
          <h1>{driver.fullName}</h1>
          <p className="muted">
            {driver.currentVehiclePlate ? `Vehicul activ ${driver.currentVehiclePlate}` : 'Fără vehicul activ setat'}
          </p>
        </div>

        <div className="status-pills">
          <span className={`pill pill-${driver.status.toLowerCase()}`}>{formatStatusLabel(driver.status)}</span>
          <span className={`pill pill-${realtime.connectionState}`}>
            {realtime.connectionState === 'connected'
              ? 'Conectat'
              : realtime.connectionState === 'connecting'
                ? 'Se conectează...'
                : 'Fără conexiune'}
          </span>
        </div>
      </section>

      <section className="grid">
        <article className="panel">
          <header className="panel-header">
            <div>
              <h2>Disponibilitate</h2>
              <p className="muted">Schimbă rapid starea din aplicație.</p>
            </div>
          </header>

          <div className="actions-row">
            <button
              className="primary-button"
              disabled={availabilityPending || driver.status === 'DISPONIBIL'}
              onClick={async () => {
                try {
                  setAvailabilityPending(true);
                  await realtime.updateAvailability('DISPONIBIL');
                  await queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
                } catch (error) {
                  setActionError(error instanceof Error ? error.message : 'Nu am putut activa modul online.');
                } finally {
                  setAvailabilityPending(false);
                }
              }}
            >
              Online
            </button>
            <button
              className="secondary-button"
              disabled={availabilityPending || driver.status === 'OFFLINE'}
              onClick={async () => {
                try {
                  setAvailabilityPending(true);
                  await realtime.updateAvailability('OFFLINE');
                  await queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
                } catch (error) {
                  setActionError(error instanceof Error ? error.message : 'Nu am putut activa modul offline.');
                } finally {
                  setAvailabilityPending(false);
                }
              }}
            >
              Offline
            </button>
          </div>

          <dl className="metrics">
            <div>
              <dt>Rating</dt>
              <dd>{driver.ratingAvg.toLocaleString('ro-RO', { maximumFractionDigits: 2 })}</dd>
            </div>
            <div>
              <dt>Curse</dt>
              <dd>{driver.totalRides}</dd>
            </div>
            <div>
              <dt>Kilometri</dt>
              <dd>{driver.totalKm.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} km</dd>
            </div>
          </dl>

          {realtime.locationError ? <p className="field-error">{realtime.locationError}</p> : null}
        </article>

        <article className="panel accent-panel">
          <header className="panel-header">
            <div>
              <h2>Cursa ta</h2>
              <p className="muted">Ofertele noi apar aici. Ai câteva secunde să le accepți.</p>
            </div>
          </header>

          {!activeRide ? (
            <div className="empty-state">
              <strong>Nicio cursă activă.</strong>
              <span>Rămâi online ca să primești următoarea comandă.</span>
            </div>
          ) : activeRide.status === 'ASSIGNED' ? (
            <div className="offer-card">
              <span className="offer-badge">Ofertă nouă</span>
              <h3>
                {activeRide.pickupAddress} <small>{'->'}</small> {activeRide.dropoffAddress}
              </h3>
              <p className="muted">
                {formatCurrency(activeRide.price)} • {activeRide.distanceKm.toFixed(1)} km • {activeRide.durationMin} min
              </p>
              <RideDetails ride={activeRide} showActions={false} />
              <div className="countdown">{remainingOfferSeconds}s</div>
              <div className="actions-row">
                <button className="primary-button" disabled={acceptMutation.isPending} onClick={() => acceptMutation.mutate()}>
                  Acceptă
                </button>
                <button className="danger-button" disabled={rejectMutation.isPending} onClick={() => rejectMutation.mutate()}>
                  Respinge
                </button>
              </div>
            </div>
          ) : (
            <div className="ride-card">
              <span className="offer-badge">
                {activeRide.status === 'IN_PROGRESS' ? 'În cursă' : arrivedAt ? 'Ai ajuns — aștepți clientul' : 'Spre client'}
              </span>
              <h3>{activeRide.pickupAddress}</h3>
              <p className="muted">Destinație: {activeRide.dropoffAddress}</p>
              <p className="muted">Valoare estimată: {formatCurrency(activeRide.price)}</p>
              <RideDetails ride={activeRide} />
              {arrivedAt ? (
                <p className="waiting-note">
                  Ai anunțat sosirea la{' '}
                  {new Date(arrivedAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
                  {waitingMinutes > 0 ? ` · aștepți de ${waitingMinutes} min` : ''}. Clientul a fost anunțat în aplicație.
                </p>
              ) : null}
              <div className="actions-row">
                {activeRide.status === 'DRIVER_ON_WAY' && !arrivedAt ? (
                  <button
                    className="primary-button"
                    disabled={arrivedMutation.isPending}
                    onClick={() => arrivedMutation.mutate()}
                  >
                    {arrivedMutation.isPending ? 'Se anunță...' : 'Am ajuns'}
                  </button>
                ) : null}
                {activeRide.status === 'DRIVER_ON_WAY' ? (
                  <button
                    className={arrivedAt ? 'primary-button' : 'secondary-button'}
                    disabled={startMutation.isPending}
                    onClick={() => startMutation.mutate()}
                  >
                    Client preluat
                  </button>
                ) : null}
                {activeRide.status === 'IN_PROGRESS' ? (
                  <button
                    className="primary-button"
                    disabled={completeMutation.isPending}
                    onClick={() => completeMutation.mutate()}
                  >
                    Finalizează cursa
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {actionError ? <p className="field-error">{actionError}</p> : null}
        </article>

        <article className="panel">
          <header className="panel-header">
            <div>
              <h2>Notificări</h2>
              <p className="muted">Primești comenzile și mesajele chiar dacă aplicația nu e deschisă pe ecran.</p>
            </div>
          </header>

          {!pushNotifications.supported ? (
            <div className="empty-state">
              <strong>Notificările nu merg în acest browser.</strong>
              <span>Folosește Chrome pe Android sau adaugă aplicația pe ecranul principal al iPhone-ului.</span>
            </div>
          ) : (
            <div className="stack compact-stack">
              <div className="status-copy">
                <span className={`pill ${pushNotifications.enabled ? 'pill-connected' : 'pill-disconnected'}`}>
                  {pushNotifications.enabled
                    ? 'Active'
                    : pushNotifications.permission === 'denied'
                      ? 'Blocate'
                      : pushNotifications.configured
                        ? 'Oprite'
                        : 'Indisponibile momentan'}
                </span>
                <p className="muted">
                  {pushNotifications.enabled
                    ? 'Telefonul te anunță la fiecare comandă nouă și la mesajele de la dispecerat.'
                    : pushNotifications.permission === 'denied'
                      ? 'Notificările sunt blocate. Permite-le din setările browserului pentru acest site.'
                      : 'Activează notificările ca să nu ratezi nicio comandă.'}
                </p>
              </div>

              <div className="actions-row">
                <button
                  className="primary-button"
                  disabled={pushNotifications.isLoading || pushNotifications.enabled}
                  onClick={() => void pushNotifications.enablePush()}
                >
                  Activează notificările
                </button>
                <button
                  className="secondary-button"
                  disabled={pushNotifications.isLoading || !pushNotifications.enabled}
                  onClick={() => void pushNotifications.disablePush()}
                >
                  Dezactivează
                </button>
              </div>

              {pushNotifications.error ? <p className="field-error">{pushNotifications.error}</p> : null}
            </div>
          )}
        </article>
      </section>

      {activeRide && accessToken && activeRide.status !== 'ASSIGNED' ? (
        <RideChat rideId={activeRide.id} accessToken={accessToken} currentUserId={user?.id} />
      ) : null}

      <section className="panel footer-panel">
        <div>
          <strong>{user?.email}</strong>
          <p className="muted">
            Cât ești online, poziția ta se trimite automat dispeceratului, inclusiv după o pierdere de semnal.
          </p>
          {gpsBuffer.bufferedCount > 0 ? (
            <p className="muted">Poziții de trimis când revine semnalul: {gpsBuffer.bufferedCount}</p>
          ) : null}
        </div>
        <button className="ghost-button" disabled={isLoggingOut} onClick={() => logout()}>
          {isLoggingOut ? 'Se închide...' : 'Ieși din cont'}
        </button>
      </section>
    </main>
  );
};

const DriverApp = ({ networkStatus }: { networkStatus: NetworkStatusState }) => {
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const completeBootstrap = useAuthStore((state) => state.completeBootstrap);
  const { isAuthenticated, isBootstrapping } = useAuth();

  useEffect(() => {
    let isMounted = true;

    void apiService
      .restoreSession()
      .then((session) => {
        if (!isMounted) {
          return;
        }

        if (session) {
          setSession(session);
          return;
        }

        clearSession();
      })
      .finally(() => {
        if (isMounted) {
          completeBootstrap();
        }
      });

    return () => {
      isMounted = false;
    };
  }, [clearSession, completeBootstrap, setSession]);

  if (isBootstrapping) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <span className="eyebrow">RVR Taxi Șofer</span>
          <h1>Se restaurează sesiunea...</h1>
        </section>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return <DriverWorkspace networkStatus={networkStatus} />;
};

const AppRuntime = () => {
  const networkStatus = useNetworkStatus();
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    const updateServiceWorker = registerSW({
      onNeedRefresh() {
        if (window.confirm('Există o versiune nouă a aplicației. Vrei să o actualizezi acum?')) {
          void updateServiceWorker(true);
        }
      },
      onOfflineReady() {
        console.info('Aplicația RVR Taxi Șofer este gata pentru utilizare offline.');
      },
    });
  }, []);

  useEffect(() => {
    void syncDriverServiceWorkerAccessToken(accessToken ?? null);
  }, [accessToken]);

  return (
    <>
      <OfflineBanner
        isOnline={networkStatus.isOnline}
        wasOffline={networkStatus.wasOffline}
        offlineSince={networkStatus.offlineSince}
        pendingLocationCount={networkStatus.pendingLocationCount}
      />
      <DriverApp networkStatus={networkStatus} />
    </>
  );
};

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <AppRuntime />
  </QueryClientProvider>
);

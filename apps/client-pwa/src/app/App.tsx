import { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClientAppConfig, ClientRideRecord } from '@taxi/shared';
import { AccountScreen } from '@/features/account/AccountScreen';
import { RidesScreen } from '@/features/account/RidesScreen';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { OrderScreen } from '@/features/order/OrderScreen';
import { clearPendingCardOrder, readPendingCardOrder } from '@/features/order/pendingCardOrder';
import { CARD_HOLD_RETURN_PARAM } from '@/features/payments/CardHoldForm';
import { ActiveRideScreen } from '@/features/ride/ActiveRideScreen';
import { FinishedRideCard } from '@/features/ride/FinishedRideCard';
import { isRideActive } from '@/lib/format';
import { apiService } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true } },
});

type Tab = 'order' | 'rides' | 'account';

const DISMISSED_KEY = 'rvr-dismissed-finished-rides';
const FINISHED_CARD_WINDOW_MS = 24 * 60 * 60 * 1000;

const readDismissed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

const STRIPE_RETURN_PARAMS = ['payment_intent', 'payment_intent_client_secret', 'redirect_status', 'rideId', CARD_HOLD_RETURN_PARAM];

const clearStripeReturnParams = () => {
  const url = new URL(window.location.href);
  STRIPE_RETURN_PARAMS.forEach((key) => url.searchParams.delete(key));
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
};

/**
 * Finishes payments that went through the bank's own page: a card hold placed while ordering
 * (?cardHold=1) creates the ride; a pay-after-ride payment (?rideId=…) is synced.
 */
const useStripeReturn = () => {
  const client = useQueryClient();
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentIntentId = params.get('payment_intent');

    if (!paymentIntentId) {
      return;
    }

    const finish = async () => {
      if (params.get(CARD_HOLD_RETURN_PARAM)) {
        const order = readPendingCardOrder();

        if (!order || params.get('redirect_status') !== 'succeeded') {
          setMessage({ tone: 'error', text: 'Cardul nu a fost confirmat. Comanda nu a fost trimisă.' });
          return;
        }

        await apiService.createRide({ ...order.route, notes: order.notes, paymentMethod: 'CARD', paymentIntentId });
        clearPendingCardOrder();
        setMessage({ tone: 'info', text: 'Cardul a fost confirmat și comanda a fost trimisă.' });
      } else if (params.get('rideId')) {
        await apiService.syncRidePayment(params.get('rideId')!).catch(() => undefined);
        setMessage({ tone: 'info', text: 'Plata a fost înregistrată.' });
      }
    };

    void finish()
      .catch((error) =>
        setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Nu am putut finaliza plata.' })
      )
      .finally(() => {
        clearStripeReturnParams();
        void client.invalidateQueries();
      });
  }, [client]);

  return { message, dismiss: () => setMessage(null) };
};

const ClientShell = ({ config }: { config: ClientAppConfig }) => {
  const client = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);
  const [tab, setTab] = useState<Tab>('order');
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const stripeReturn = useStripeReturn();

  const profileQuery = useQuery({ queryKey: ['client-profile'], queryFn: () => apiService.getProfile() });
  const ridesQuery = useQuery({
    queryKey: ['client-rides'],
    queryFn: () => apiService.getRideHistory(),
    refetchInterval: (query) => (query.state.data?.some(isRideActive) ? 15_000 : 60_000),
  });
  const invoicesQuery = useQuery({ queryKey: ['client-invoices'], queryFn: () => apiService.getInvoices(), enabled: tab === 'rides' });
  const savedQuery = useQuery({ queryKey: ['client-saved-addresses'], queryFn: () => apiService.getSavedAddresses() });

  const rides = useMemo(() => ridesQuery.data ?? [], [ridesQuery.data]);
  const activeRide = rides.find(isRideActive) ?? null;
  const finishedRide = rides.find(
    (ride): ride is ClientRideRecord =>
      ride.status === 'COMPLETED' &&
      !dismissed.includes(ride.id) &&
      Date.now() - new Date(ride.completedAt ?? ride.createdAt).getTime() < FINISHED_CARD_WINDOW_MS &&
      (!ride.ratingScore || ride.paymentMethod === 'CARD')
  );

  const dismissFinished = (rideId: string) => {
    const next = [...dismissed, rideId].slice(-50);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    setDismissed(next);
  };

  const refreshRides = () => {
    void client.invalidateQueries({ queryKey: ['client-rides'] });
    void client.invalidateQueries({ queryKey: ['client-ride-tracking'] });
  };

  return (
    <div className="app">
      <header className="app-header">
        <img src="/favicon.svg" alt="" width={32} height={32} />
        <strong>RVR Taxi</strong>
      </header>

      <main className="app-main">
        {stripeReturn.message ? (
          <div className={stripeReturn.message.tone === 'error' ? 'error-box' : 'info-box'} role="status">
            {stripeReturn.message.text}{' '}
            <button type="button" className="text-button" onClick={stripeReturn.dismiss}>
              Închide
            </button>
          </div>
        ) : null}

        {tab === 'order' ? (
          activeRide ? (
            <ActiveRideScreen ride={activeRide} onChanged={refreshRides} />
          ) : (
            <div className="stack">
              {finishedRide ? (
                <FinishedRideCard
                  ride={finishedRide}
                  config={config}
                  receiptEmail={profileQuery.data?.email}
                  onDone={refreshRides}
                  onDismiss={() => dismissFinished(finishedRide.id)}
                />
              ) : null}
              <OrderScreen config={config} savedAddresses={savedQuery.data ?? []} onOrdered={refreshRides} />
            </div>
          )
        ) : null}

        {tab === 'rides' ? (
          <RidesScreen rides={rides} invoices={invoicesQuery.data ?? []} isLoading={ridesQuery.isPending} />
        ) : null}

        {tab === 'account' ? (
          <AccountScreen
            config={config}
            profile={profileQuery.data}
            savedAddresses={savedQuery.data ?? []}
            onLogout={() => {
              void apiService
                .logout()
                .catch(() => undefined)
                .finally(() => {
                  clearSession();
                  client.clear();
                });
            }}
          />
        ) : null}
      </main>

      <nav className="tab-bar" aria-label="Navigare">
        {(
          [
            ['order', activeRide ? 'Cursa ta' : 'Comandă'],
            ['rides', 'Curse'],
            ['account', 'Cont'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={tab === value ? 'tab tab-active' : 'tab'}
            aria-current={tab === value ? 'page' : undefined}
            onClick={() => setTab(value)}
          >
            {label}
            {value === 'order' && activeRide && tab !== 'order' ? <span className="tab-dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </nav>
    </div>
  );
};

const ClientRuntime = () => {
  const status = useAuthStore((state) => state.status);
  const session = useAuthStore((state) => state.session);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const completeBootstrap = useAuthStore((state) => state.completeBootstrap);
  const configQuery = useQuery({ queryKey: ['client-config'], queryFn: () => apiService.getConfig(), staleTime: 5 * 60_000 });

  useEffect(() => {
    // Remove the previous persisted access token from browsers upgrading from older builds.
    localStorage.removeItem('taxi-client-session');
    let isMounted = true;

    void apiService
      .restoreSession()
      .then((restoredSession) => {
        if (!isMounted) return;
        if (restoredSession) {
          setSession(restoredSession);
        } else {
          clearSession();
        }
      })
      .catch(() => {
        if (isMounted) clearSession();
      })
      .finally(() => {
        if (isMounted) completeBootstrap();
      });

    return () => {
      isMounted = false;
    };
  }, [clearSession, completeBootstrap, setSession]);

  if (status === 'bootstrapping') {
    return <div className="app-loading">Se verifică sesiunea...</div>;
  }

  if (!session) {
    return <LoginScreen />;
  }

  if (configQuery.isPending) {
    return <div className="app-loading">Se încarcă...</div>;
  }

  if (!configQuery.data) {
    return (
      <div className="app-loading">
        <div className="error-box">
          {configQuery.error instanceof Error ? configQuery.error.message : 'Nu am putut încărca aplicația.'}
        </div>
        <button type="button" className="primary-button" onClick={() => void configQuery.refetch()}>
          Reîncearcă
        </button>
      </div>
    );
  }

  return <ClientShell config={configQuery.data} />;
};

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <ClientRuntime />
  </QueryClientProvider>
);

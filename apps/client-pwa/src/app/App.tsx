import { useEffect, useMemo, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClientSavedAddressRecord, PaymentMethod, PublicRideTrackingState, Ride, RideRatingScore } from '@taxi/shared';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { PaymentCheckout } from '@/features/payments/PaymentCheckout';
import { TrackingMap } from '@/features/tracking/TrackingMap';
import { apiService } from '@/services/api';
import { createTrackingSocket } from '@/services/socket';
import { useAuthStore } from '@/store/authStore';

const queryClient = new QueryClient();
const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
const paymentReturnStripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

const statusLabels: Record<Ride['status'], string> = {
  PENDING: 'În așteptare',
  ASSIGNED: 'Asignată',
  DRIVER_ON_WAY: 'Șofer în drum',
  IN_PROGRESS: 'În desfășurare',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
};

const hasDriverArrived = (ride: Pick<Ride, 'status' | 'arrivedAt'>) => ride.status === 'DRIVER_ON_WAY' && Boolean(ride.arrivedAt);

const getRideStatusLabel = (ride: Pick<Ride, 'status' | 'arrivedAt'>) =>
  hasDriverArrived(ride) ? 'Șoferul te așteaptă' : statusLabels[ride.status] ?? ride.status;

const paymentStatusLabels = {
  PENDING: 'În așteptare',
  COMPLETED: 'Plătită',
  FAILED: 'Eșuată',
  REFUNDED: 'Rambursată',
} as const;

const formatMoney = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: 2,
  }).format(value);

const formatDateTime = (value?: string) => {
  if (!value) {
    return 'Moment indisponibil';
  }

  return new Date(value).toLocaleString('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatRelativeTime = (value?: string) => {
  if (!value) {
    return 'așteptăm prima localizare GPS';
  }

  const differenceMs = Date.now() - new Date(value).getTime();
  const differenceMinutes = Math.max(0, Math.round(differenceMs / 60_000));

  if (differenceMinutes < 1) {
    return 'chiar acum';
  }

  if (differenceMinutes < 60) {
    return `acum ${differenceMinutes} min`;
  }

  return formatDateTime(value);
};

const toRadians = (value: number) => (value * Math.PI) / 180;

const getDistanceKm = (originLat: number, originLng: number, destinationLat: number, destinationLng: number) => {
  const earthRadiusKm = 6_371;
  const deltaLat = toRadians(destinationLat - originLat);
  const deltaLng = toRadians(destinationLng - originLng);
  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(toRadians(originLat)) *
      Math.cos(toRadians(destinationLat)) *
      Math.sin(deltaLng / 2) *
      Math.sin(deltaLng / 2);

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getTrackingEtaLabel = (trackingState: PublicRideTrackingState | null | undefined) => {
  if (!trackingState) {
    return 'Se sincronizează...';
  }

  if (trackingState.ride.status === 'PENDING') {
    return 'Se caută un șofer disponibil';
  }

  if (hasDriverArrived(trackingState.ride)) {
    return 'Șoferul a ajuns';
  }

  if (!trackingState.lastLocation) {
    return trackingState.ride.status === 'IN_PROGRESS'
      ? 'Cursa este în desfășurare'
      : 'Șoferul a fost alocat și se sincronizează';
  }

  const target =
    trackingState.ride.status === 'IN_PROGRESS'
      ? trackingState.ride.dropoffLat !== undefined && trackingState.ride.dropoffLng !== undefined
        ? {
            lat: trackingState.ride.dropoffLat,
            lng: trackingState.ride.dropoffLng,
            label: 'destinație',
            speedKmH: 24,
          }
        : null
      : trackingState.ride.pickupLat !== undefined && trackingState.ride.pickupLng !== undefined
        ? {
            lat: trackingState.ride.pickupLat,
            lng: trackingState.ride.pickupLng,
            label: 'punctul de ridicare',
            speedKmH: 28,
          }
        : null;

  if (!target) {
    return trackingState.ride.status === 'IN_PROGRESS' ? 'ETA orientativ indisponibil' : 'Șoferul este în drum';
  }

  const distanceKm = getDistanceKm(
    trackingState.lastLocation.lat,
    trackingState.lastLocation.lng,
    target.lat,
    target.lng
  );
  const estimatedMinutes = Math.max(2, Math.round((distanceKm / target.speedKmH) * 60));

  return `${estimatedMinutes} min până la ${target.label}`;
};

type PaymentReturnState = {
  status: 'idle' | 'loading' | 'success' | 'failed';
  rideId?: string;
  receiptUrl?: string;
  message?: string;
};

type TrackingTransportState = 'idle' | 'connecting' | 'socket' | 'polling';

const getTrackingSyncLabel = (transport: TrackingTransportState) => {
  switch (transport) {
    case 'socket':
      return 'Live prin WebSocket. Fallback HTTP la fiecare 60 secunde.';
    case 'connecting':
      return 'Conectăm canalul live pentru tracking.';
    case 'polling':
      return 'Canalul live nu este disponibil. Folosim refresh HTTP la fiecare 15 secunde.';
    default:
      return 'Se pregătește tracking-ul live pentru această cursă.';
  }
};

const clearPaymentReturnParams = () => {
  const url = new URL(window.location.href);
  ['rideId', 'payment_intent', 'payment_intent_client_secret', 'redirect_status'].forEach((key) => {
    url.searchParams.delete(key);
  });

  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
};

const ClientWorkspace = () => {
  const queryClient = useQueryClient();
  const session = useAuthStore((state) => state.session);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [rideForm, setRideForm] = useState({
    pickupAddress: '',
    dropoffAddress: '',
    promoCode: '',
    notes: '',
    paymentMethod: 'CARD' as PaymentMethod,
  });
  const [estimate, setEstimate] = useState<Awaited<ReturnType<typeof apiService.getPriceEstimate>> | null>(null);
  const [ratingDraft, setRatingDraft] = useState({
    score: 5 as RideRatingScore,
    comment: '',
  });
  const [ratingNotice, setRatingNotice] = useState('');
  const [paymentReceiptEmail, setPaymentReceiptEmail] = useState('');
  const [paymentNotice, setPaymentNotice] = useState('');
  const [paymentReturnState, setPaymentReturnState] = useState<PaymentReturnState>({ status: 'idle' });
  const [paymentReturnRideId, setPaymentReturnRideId] = useState<string | null>(null);
  const [trackingTransport, setTrackingTransport] = useState<TrackingTransportState>('idle');
  const [favoriteDraft, setFavoriteDraft] = useState({
    label: '',
    source: 'pickup' as 'pickup' | 'dropoff',
  });
  const [favoriteNotice, setFavoriteNotice] = useState('');

  const profileQuery = useQuery({
    queryKey: ['client-profile'],
    queryFn: () => apiService.getProfile(),
  });

  const ridesQuery = useQuery({
    queryKey: ['client-rides'],
    queryFn: () => apiService.getRideHistory(),
    refetchInterval: 15_000,
  });

  const invoicesQuery = useQuery({
    queryKey: ['client-invoices'],
    queryFn: () => apiService.getInvoices(),
  });

  const savedAddressesQuery = useQuery({
    queryKey: ['client-saved-addresses'],
    queryFn: () => apiService.getSavedAddresses(),
  });

  const activeRide = useMemo(
    () => (ridesQuery.data ?? []).find((ride) => ride.status !== 'COMPLETED' && ride.status !== 'CANCELLED') ?? null,
    [ridesQuery.data]
  );

  const pendingRatingRide = useMemo(
    () => (ridesQuery.data ?? []).find((ride) => ride.status === 'COMPLETED' && !ride.ratingScore) ?? null,
    [ridesQuery.data]
  );

  const paymentRide = useMemo(
    () =>
      (paymentReturnRideId
        ? (ridesQuery.data ?? []).find(
            (ride) => ride.id === paymentReturnRideId && ride.status === 'COMPLETED' && ride.paymentMethod === 'CARD'
          )
        : null) ??
      (ridesQuery.data ?? []).find((ride) => ride.status === 'COMPLETED' && ride.paymentMethod === 'CARD') ??
      null,
    [paymentReturnRideId, ridesQuery.data]
  );
  const favoriteDraftAddress =
    favoriteDraft.source === 'pickup' ? rideForm.pickupAddress.trim() : rideForm.dropoffAddress.trim();

  const trackingQuery = useQuery({
    queryKey: ['client-ride-tracking', activeRide?.id],
    queryFn: () => apiService.getRideTrackingState(activeRide!.id),
    enabled: Boolean(activeRide),
    refetchInterval: activeRide ? (trackingTransport === 'socket' ? 60_000 : 15_000) : false,
    retry: false,
  });

  const paymentQuery = useQuery({
    queryKey: ['client-ride-payment', paymentRide?.id],
    queryFn: () => apiService.getRidePayment(paymentRide!.id),
    enabled: Boolean(paymentRide),
    refetchInterval: paymentRide ? 10_000 : false,
  });

  useEffect(() => {
    if (!paymentReceiptEmail && profileQuery.data?.email) {
      setPaymentReceiptEmail(profileQuery.data.email);
    }
  }, [paymentReceiptEmail, profileQuery.data?.email]);

  useEffect(() => {
    if (!activeRide?.id) {
      setTrackingTransport('idle');
      return;
    }

    if (!trackingQuery.data?.token) {
      setTrackingTransport('polling');
      return;
    }

    const trackingCacheKey = ['client-ride-tracking', activeRide.id] as const;
    const socket = createTrackingSocket();

    const updateTrackingState = (
      updater:
        | PublicRideTrackingState
        | ((currentState: PublicRideTrackingState | undefined) => PublicRideTrackingState | undefined)
    ) => {
      queryClient.setQueryData<PublicRideTrackingState | undefined>(trackingCacheKey, updater);
    };

    const handleConnect = () => {
      setTrackingTransport('connecting');
      socket.emit('join:tracking', { token: trackingQuery.data.token }, (acknowledge?: { ok?: boolean }) => {
        if (acknowledge?.ok) {
          return;
        }

        setTrackingTransport('polling');
      });
    };

    const handleState = (nextState: PublicRideTrackingState) => {
      setTrackingTransport('socket');
      updateTrackingState(nextState);
    };

    const handleRideUpdated = (ride: Ride) => {
      setTrackingTransport('socket');
      updateTrackingState((currentState) => {
        if (!currentState) {
          return currentState;
        }

        const nextDriverId = ride.driverId ?? currentState.driver?.id;
        const nextDriverName = ride.driverName ?? currentState.driver?.fullName;

        return {
          ...currentState,
          ride,
          driver:
            nextDriverId && nextDriverName
              ? {
                  id: nextDriverId,
                  fullName: nextDriverName,
                  phone: currentState.driver?.phone,
                  vehiclePlate: ride.vehiclePlate ?? currentState.driver?.vehiclePlate,
                }
              : undefined,
        };
      });
      void queryClient.invalidateQueries({ queryKey: ['client-rides'] });
    };

    const handleDriverLocation = (payload: { lat: number; lng: number; heading?: number }) => {
      setTrackingTransport('socket');
      updateTrackingState((currentState) =>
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
      setTrackingTransport('socket');
      updateTrackingState((currentState) =>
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
      void queryClient.invalidateQueries({ queryKey: ['client-rides'] });
    };

    const handleInvalid = () => {
      setTrackingTransport('polling');
      void queryClient.invalidateQueries({ queryKey: trackingCacheKey });
    };

    const handleDisconnect = () => {
      setTrackingTransport('polling');
    };

    socket.on('connect', handleConnect);
    socket.on('tracking:state', handleState);
    socket.on('ride:updated', handleRideUpdated);
    socket.on('driver:location', handleDriverLocation);
    socket.on('ride:cancelled', handleRideCancelled);
    socket.on('tracking:invalid', handleInvalid);
    socket.on('connect_error', handleDisconnect);
    socket.on('disconnect', handleDisconnect);

    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('tracking:state', handleState);
      socket.off('ride:updated', handleRideUpdated);
      socket.off('driver:location', handleDriverLocation);
      socket.off('ride:cancelled', handleRideCancelled);
      socket.off('tracking:invalid', handleInvalid);
      socket.off('connect_error', handleDisconnect);
      socket.off('disconnect', handleDisconnect);
      socket.close();
    };
  }, [activeRide?.id, queryClient, trackingQuery.data?.token]);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const clientSecret = searchParams.get('payment_intent_client_secret');
    const rideId = searchParams.get('rideId');

    if (!clientSecret) {
      return;
    }

    setPaymentReturnRideId(rideId);
    setPaymentReturnState({
      status: 'loading',
      rideId: rideId ?? undefined,
      message: 'Verificăm plata întoarsă din Stripe.',
    });

    if (!paymentReturnStripePromise) {
      setPaymentReturnState({
        status: 'failed',
        rideId: rideId ?? undefined,
        message: 'Plata s-a întors din Stripe, dar cheia publică Stripe lipsește din configurația PWA.',
      });
      clearPaymentReturnParams();
      return;
    }

    void paymentReturnStripePromise.then(async (stripe) => {
      if (!stripe) {
        setPaymentReturnState({
          status: 'failed',
          rideId: rideId ?? undefined,
          message: 'Nu am putut inițializa Stripe pentru confirmarea plății.',
        });
        clearPaymentReturnParams();
        return;
      }

      const { paymentIntent, error } = await stripe.retrievePaymentIntent(clientSecret);

      if (error || !paymentIntent) {
        setPaymentReturnState({
          status: 'failed',
          rideId: rideId ?? undefined,
          message: 'Plata nu a putut fi validată după revenirea din Stripe.',
        });
        clearPaymentReturnParams();
        return;
      }

      if (paymentIntent.status !== 'succeeded') {
        setPaymentReturnState({
          status: 'failed',
          rideId: rideId ?? undefined,
          message: 'Stripe nu a confirmat plata. Poți relua checkout-ul pentru această cursă.',
        });
        clearPaymentReturnParams();
        return;
      }

      let receiptUrl: string | undefined;
      let syncedPayment:
        | Awaited<ReturnType<typeof apiService.syncRidePayment>>
        | null = null;

      if (rideId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['client-rides'] }),
          queryClient.invalidateQueries({ queryKey: ['client-invoices'] }),
          queryClient.invalidateQueries({ queryKey: ['client-ride-payment', rideId] }),
        ]);

        try {
          syncedPayment = await apiService.syncRidePayment(rideId);
          receiptUrl = syncedPayment.receiptUrl;
        } catch {
          try {
            const payment = await apiService.getRidePayment(rideId);
            receiptUrl = payment?.receiptUrl;
          } catch {
            receiptUrl = undefined;
          }
        }

        if (syncedPayment?.status === 'FAILED') {
          setPaymentReturnState({
            status: 'failed',
            rideId: rideId ?? undefined,
            message: syncedPayment.failureReason ?? 'Plata nu a putut fi confirmată la sincronizarea cu backend-ul.',
          });
          clearPaymentReturnParams();
          return;
        }
      }

      setPaymentReturnState({
        status: 'success',
        rideId: rideId ?? undefined,
        receiptUrl,
        message: receiptUrl
          ? 'Plata a fost confirmată și chitanța este disponibilă.'
          : syncedPayment?.status === 'COMPLETED'
            ? 'Plata a fost confirmată și sincronizată în aplicație.'
            : 'Plata a fost confirmată de Stripe. Sincronizăm statusul local și chitanța.',
      });
      clearPaymentReturnParams();
    });
  }, [queryClient]);

  useEffect(() => {
    setPaymentNotice('');
  }, [paymentRide?.id]);

  useEffect(() => {
    if (
      paymentQuery.data?.status === 'COMPLETED' ||
      paymentQuery.data?.status === 'FAILED' ||
      paymentQuery.data?.status === 'REFUNDED'
    ) {
      setPaymentNotice('');
    }
  }, [paymentQuery.data?.status]);

  useEffect(() => {
    if (paymentReturnState.status !== 'success') {
      return;
    }

    if (paymentReturnRideId && paymentQuery.data?.status === 'COMPLETED') {
      setPaymentReturnState((current) => ({
        ...current,
        receiptUrl: paymentQuery.data?.receiptUrl ?? current.receiptUrl,
        message: paymentQuery.data?.receiptUrl
          ? 'Plata a fost confirmată și chitanța este disponibilă.'
          : 'Plata a fost confirmată și sincronizată în aplicație.',
      }));
    }
  }, [paymentQuery.data?.receiptUrl, paymentQuery.data?.status, paymentReturnRideId, paymentReturnState.status]);

  const estimateMutation = useMutation({
    mutationFn: () =>
      apiService.getPriceEstimate({
        pickupAddress: rideForm.pickupAddress,
        dropoffAddress: rideForm.dropoffAddress,
        promoCode: rideForm.promoCode.trim() || undefined,
      }),
    onSuccess: (result) => {
      setEstimate(result);
    },
  });

  const createRideMutation = useMutation({
    mutationFn: () =>
      apiService.createRide({
        ...rideForm,
        promoCode: rideForm.promoCode.trim() || undefined,
        notes: rideForm.notes.trim() || undefined,
        name: profileQuery.data?.name,
        email: profileQuery.data?.email,
      }),
    onSuccess: async () => {
      setRideForm({
        pickupAddress: '',
        dropoffAddress: '',
        promoCode: '',
        notes: '',
        paymentMethod: 'CARD',
      });
      setEstimate(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client-rides'] }),
        queryClient.invalidateQueries({ queryKey: ['client-invoices'] }),
      ]);
    },
  });

  const cancelRideMutation = useMutation({
    mutationFn: (rideId: string) => apiService.cancelRide(rideId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['client-rides'] }),
        queryClient.invalidateQueries({ queryKey: ['client-ride-tracking'] }),
      ]);
    },
  });

  const submitRatingMutation = useMutation({
    mutationFn: () =>
      apiService.submitRideRating(pendingRatingRide!.id, {
        score: ratingDraft.score,
        comment: ratingDraft.comment.trim() || undefined,
      }),
    onSuccess: async () => {
      setRatingDraft({
        score: 5,
        comment: '',
      });
      setRatingNotice('Mulțumim. Evaluarea a fost salvată.');
      await queryClient.invalidateQueries({ queryKey: ['client-rides'] });
    },
  });

  const createSavedAddressMutation = useMutation({
    mutationFn: () =>
      apiService.createSavedAddress({
        label: favoriteDraft.label.trim(),
        address: favoriteDraftAddress,
      }),
    onSuccess: async (savedAddress) => {
      setFavoriteDraft({
        label: '',
        source: favoriteDraft.source,
      });
      setFavoriteNotice(`Adresa "${savedAddress.label}" a fost salvată la favorite.`);
      await queryClient.invalidateQueries({ queryKey: ['client-saved-addresses'] });
    },
  });

  const useSavedAddressMutation = useMutation({
    mutationFn: (savedAddressId: string) => apiService.useSavedAddress(savedAddressId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['client-saved-addresses'] });
    },
  });

  const deleteSavedAddressMutation = useMutation({
    mutationFn: (savedAddressId: string) => apiService.deleteSavedAddress(savedAddressId),
    onSuccess: async () => {
      setFavoriteNotice('Adresa favorită a fost ștearsă.');
      await queryClient.invalidateQueries({ queryKey: ['client-saved-addresses'] });
    },
  });

  const applySavedAddress = (field: 'pickup' | 'dropoff', savedAddress: ClientSavedAddressRecord) => {
    setRideForm((current) => ({
      ...current,
      pickupAddress: field === 'pickup' ? savedAddress.address : current.pickupAddress,
      dropoffAddress: field === 'dropoff' ? savedAddress.address : current.dropoffAddress,
    }));
    setEstimate(null);
    setFavoriteNotice(
      `Adresa "${savedAddress.label}" a fost aplicată pentru ${field === 'pickup' ? 'ridicare' : 'destinație'}.`
    );
    useSavedAddressMutation.mutate(savedAddress.id);
  };

  const workspaceErrorMessage =
    (estimateMutation.error instanceof Error && estimateMutation.error.message) ||
    (createRideMutation.error instanceof Error && createRideMutation.error.message) ||
    (cancelRideMutation.error instanceof Error && cancelRideMutation.error.message) ||
    '';
  const savedAddressErrorMessage =
    (savedAddressesQuery.error instanceof Error && savedAddressesQuery.error.message) ||
    (createSavedAddressMutation.error instanceof Error && createSavedAddressMutation.error.message) ||
    (deleteSavedAddressMutation.error instanceof Error && deleteSavedAddressMutation.error.message) ||
    (useSavedAddressMutation.error instanceof Error && useSavedAddressMutation.error.message) ||
    '';

  const activeRideView = trackingQuery.data?.ride ?? activeRide;

  return (
    <main className="client-shell">
      <section className="hero-card">
        <div>
          <span className="eyebrow">Client PWA</span>
          <h1>{profileQuery.data?.name ?? session?.client.phone ?? 'Client Taxi'}</h1>
          <p className="muted">{profileQuery.data?.email ?? session?.client.phone}</p>
        </div>
        <button className="secondary-button" onClick={() => clearSession()}>
          Logout
        </button>
      </section>

      {paymentReturnState.status === 'loading' ? <div className="info-box">{paymentReturnState.message}</div> : null}
      {paymentReturnState.status === 'failed' ? <div className="error-box">{paymentReturnState.message}</div> : null}
      {paymentReturnState.status === 'success' ? (
        <div className="info-box">
          {paymentReturnState.message}
          {paymentReturnState.receiptUrl ? (
            <>
              {' '}
              <a className="inline-link" href={paymentReturnState.receiptUrl} target="_blank" rel="noreferrer">
                Deschide chitanța
              </a>
            </>
          ) : null}
        </div>
      ) : null}

      <section className="grid">
        <article className="panel">
          <h2>Comandă cursă</h2>
          <div className="field">
            <label htmlFor="pickup">Ridicare</label>
            <input
              id="pickup"
              value={rideForm.pickupAddress}
              onChange={(event) => setRideForm((current) => ({ ...current, pickupAddress: event.target.value }))}
              placeholder="Ex: Piața Unirii Iași"
            />
          </div>
          <div className="field">
            <label htmlFor="dropoff">Destinație</label>
            <input
              id="dropoff"
              value={rideForm.dropoffAddress}
              onChange={(event) => setRideForm((current) => ({ ...current, dropoffAddress: event.target.value }))}
              placeholder="Ex: Aeroport Iași"
            />
          </div>
          <div className="field two-columns">
            <div>
              <label htmlFor="promo">Cod promo</label>
              <input
                id="promo"
                value={rideForm.promoCode}
                onChange={(event) => setRideForm((current) => ({ ...current, promoCode: event.target.value }))}
                placeholder="WELCOME10"
              />
            </div>
            <div>
              <label htmlFor="payment-method">Plată</label>
              <select
                id="payment-method"
                value={rideForm.paymentMethod}
                onChange={(event) => setRideForm((current) => ({ ...current, paymentMethod: event.target.value as PaymentMethod }))}
              >
                <option value="CARD">Card</option>
                <option value="CASH">Cash</option>
                <option value="VOUCHER">Voucher</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="notes">Observații</label>
            <textarea
              id="notes"
              rows={3}
              value={rideForm.notes}
              onChange={(event) => setRideForm((current) => ({ ...current, notes: event.target.value }))}
              placeholder="Detalii pentru șofer"
            />
          </div>

          {estimate ? (
            <div className="estimate-card">
              <strong>{formatMoney(estimate.price)}</strong>
              <span>
                {estimate.distanceKm.toFixed(1)} km · {estimate.durationMin} min
              </span>
              <span>{estimate.zoneName ?? 'Tarif standard'}</span>
            </div>
          ) : null}

          {workspaceErrorMessage ? <div className="error-box">{workspaceErrorMessage}</div> : null}

          <div className="actions-row">
            <button
              className="secondary-button"
              disabled={estimateMutation.isPending || !rideForm.pickupAddress || !rideForm.dropoffAddress}
              onClick={() => estimateMutation.mutate()}
            >
              {estimateMutation.isPending ? 'Calculează...' : 'Estimare'}
            </button>
            <button
              className="primary-button"
              disabled={createRideMutation.isPending || !rideForm.pickupAddress || !rideForm.dropoffAddress}
              onClick={() => createRideMutation.mutate()}
            >
              {createRideMutation.isPending ? 'Se trimite...' : 'Comandă'}
            </button>
          </div>
        </article>

        <article className="panel">
          <h2>Cursa curentă</h2>
          {activeRideView ? (
            <>
              <div className="ride-card">
                <strong>{activeRideView.pickupAddress}</strong>
                <span>{activeRideView.dropoffAddress}</span>
                <span className="status-pill">{getRideStatusLabel(activeRideView)}</span>
                <span>{formatMoney(activeRideView.price)}</span>
                {activeRideView.status !== 'COMPLETED' && activeRideView.status !== 'CANCELLED' ? (
                  <button
                    className="danger-button"
                    disabled={cancelRideMutation.isPending}
                    onClick={() => cancelRideMutation.mutate(activeRideView.id)}
                  >
                    {cancelRideMutation.isPending ? 'Se anulează...' : 'Anulează cursa'}
                  </button>
                ) : null}
              </div>

              {hasDriverArrived(activeRideView) ? (
                <div className="arrival-box" role="status">
                  <strong>Șoferul a ajuns și te așteaptă.</strong>
                  <span>
                    {[
                      trackingQuery.data?.driver?.fullName ?? activeRideView.driverName,
                      trackingQuery.data?.driver?.vehiclePlate ?? activeRideView.vehiclePlate,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Ieși la punctul de ridicare.'}
                  </span>
                </div>
              ) : null}

              {trackingQuery.isPending ? (
                <div className="info-box">Se sincronizează tracking-ul cursei...</div>
              ) : trackingQuery.data ? (
                <div className="tracking-card">
                  <div className="tracking-card-header">
                    <div>
                      <strong>Tracking live</strong>
                      <div className="muted">{getTrackingSyncLabel(trackingTransport)}</div>
                    </div>
                    <span className="tracking-eta-chip">{getTrackingEtaLabel(trackingQuery.data)}</span>
                  </div>

                  <TrackingMap trackingState={trackingQuery.data} />

                  <div className="tracking-grid">
                    <div className="tracking-metric">
                      <span className="tracking-label">Șofer</span>
                      <strong>{trackingQuery.data.driver?.fullName ?? activeRideView.driverName ?? 'Se alocă'}</strong>
                    </div>
                    <div className="tracking-metric">
                      <span className="tracking-label">Vehicul</span>
                      <strong>{trackingQuery.data.driver?.vehiclePlate ?? activeRideView.vehiclePlate ?? 'Indisponibil'}</strong>
                    </div>
                    <div className="tracking-metric">
                      <span className="tracking-label">Status live</span>
                      <strong>{getRideStatusLabel(trackingQuery.data.ride)}</strong>
                    </div>
                    <div className="tracking-metric">
                      <span className="tracking-label">GPS</span>
                      <strong>{formatRelativeTime(trackingQuery.data.lastLocation?.recordedAt)}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="empty-state">Tracking-ul live devine disponibil imediat ce cursa intră în fluxul activ.</div>
              )}
            </>
          ) : (
            <div className="empty-state">Nu ai o cursă activă.</div>
          )}
        </article>
      </section>

      <section className="grid">
        <article className="panel">
          <h2>Adrese favorite</h2>

          <div className="field two-columns">
            <div>
              <label htmlFor="favorite-label">Etichetă</label>
              <input
                id="favorite-label"
                value={favoriteDraft.label}
                onChange={(event) => setFavoriteDraft((current) => ({ ...current, label: event.target.value }))}
                placeholder="Ex: Acasă"
              />
            </div>
            <div>
              <label htmlFor="favorite-source">Salvează din</label>
              <select
                id="favorite-source"
                value={favoriteDraft.source}
                onChange={(event) =>
                  setFavoriteDraft((current) => ({
                    ...current,
                    source: event.target.value as 'pickup' | 'dropoff',
                  }))
                }
              >
                <option value="pickup">Ridicare curentă</option>
                <option value="dropoff">Destinație curentă</option>
              </select>
            </div>
          </div>

          <div className="saved-address-preview">
            <span className="tracking-label">Previzualizare</span>
            <strong>{favoriteDraftAddress || 'Completează ridicarea sau destinația pentru a salva o adresă favorită.'}</strong>
          </div>

          {savedAddressErrorMessage ? <div className="error-box">{savedAddressErrorMessage}</div> : null}
          {favoriteNotice ? <div className="info-box">{favoriteNotice}</div> : null}

          <button
            className="primary-button"
            disabled={createSavedAddressMutation.isPending || !favoriteDraft.label.trim() || !favoriteDraftAddress}
            onClick={() => createSavedAddressMutation.mutate()}
          >
            {createSavedAddressMutation.isPending ? 'Se salvează...' : 'Salvează adresa'}
          </button>

          {savedAddressesQuery.isPending ? (
            <div className="empty-state">Se încarcă adresele favorite...</div>
          ) : (savedAddressesQuery.data ?? []).length === 0 ? (
            <div className="empty-state">Nu ai încă adrese favorite salvate.</div>
          ) : (
            <div className="saved-address-list">
              {savedAddressesQuery.data?.map((savedAddress) => (
                <div key={savedAddress.id} className="saved-address-card">
                  <div className="saved-address-header">
                    <strong>{savedAddress.label}</strong>
                    <span className="status-pill">Folosită la {formatDateTime(savedAddress.lastUsedAt)}</span>
                  </div>
                  <div className="muted">{savedAddress.address}</div>
                  <div className="saved-address-actions">
                    <button
                      type="button"
                      className="secondary-button compact-button"
                      onClick={() => applySavedAddress('pickup', savedAddress)}
                    >
                      Ridicare
                    </button>
                    <button
                      type="button"
                      className="secondary-button compact-button"
                      onClick={() => applySavedAddress('dropoff', savedAddress)}
                    >
                      Destinație
                    </button>
                    <button
                      type="button"
                      className="danger-button compact-button"
                      disabled={deleteSavedAddressMutation.isPending}
                      onClick={() => deleteSavedAddressMutation.mutate(savedAddress.id)}
                    >
                      Șterge
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="panel">
          <h2>Plată cu cardul</h2>
          {paymentRide ? (
            <>
              <div className="payment-summary-card">
                <div className="payment-summary-header">
                  <div>
                    <strong>{paymentRide.pickupAddress}</strong>
                    <div className="muted">{paymentRide.dropoffAddress}</div>
                    <div className="muted">Finalizată la {formatDateTime(paymentRide.completedAt)}</div>
                  </div>
                  <div className="payment-summary-meta">
                    <span className="status-pill">
                      {paymentQuery.data ? paymentStatusLabels[paymentQuery.data.status] : 'Neinițiată'}
                    </span>
                    <strong>{formatMoney(paymentRide.price)}</strong>
                  </div>
                </div>
              </div>

              {paymentNotice ? <div className="info-box">{paymentNotice}</div> : null}
              {paymentQuery.error instanceof Error ? <div className="error-box">{paymentQuery.error.message}</div> : null}

              {paymentQuery.isPending ? <div className="empty-state">Se încarcă statusul plății...</div> : null}

              {paymentQuery.data?.status === 'COMPLETED' ? (
                <div className="info-box">
                  Plata a fost confirmată.
                  {paymentQuery.data.receiptUrl ? (
                    <>
                      {' '}
                      <a className="inline-link" href={paymentQuery.data.receiptUrl} target="_blank" rel="noreferrer">
                        Deschide chitanța
                      </a>
                    </>
                  ) : null}
                </div>
              ) : paymentQuery.data?.status === 'REFUNDED' ? (
                <div className="debug-box">Plata acestei curse a fost rambursată.</div>
              ) : paymentReturnState.rideId === paymentRide.id &&
                (paymentReturnState.status === 'loading' || paymentReturnState.status === 'success') ? (
                <div className="info-box">
                  {paymentReturnState.message ?? 'Verificăm și sincronizăm plata întoarsă din Stripe.'}
                </div>
              ) : (
                <>
                  {paymentQuery.data?.status === 'PENDING' ? (
                    <div className="debug-box">
                      PaymentIntent-ul există deja. Poți continua checkout-ul sau aștepta confirmarea Stripe.
                    </div>
                  ) : null}
                  {paymentQuery.data?.status === 'FAILED' ? (
                    <div className="error-box">
                      {paymentQuery.data.failureReason ?? 'Plata anterioară a eșuat. Poți încerca din nou.'}
                    </div>
                  ) : null}

                  <PaymentCheckout
                    rideId={paymentRide.id}
                    amount={paymentRide.price}
                    receiptEmail={paymentReceiptEmail}
                    onReceiptEmailChange={setPaymentReceiptEmail}
                    onSuccess={async () => {
                      try {
                        const syncedPayment = await apiService.syncRidePayment(paymentRide.id);

                        setPaymentNotice(
                          syncedPayment.status === 'COMPLETED'
                            ? syncedPayment.receiptUrl
                              ? 'Plata a fost confirmată și chitanța este disponibilă.'
                              : 'Plata a fost confirmată și sincronizată în aplicație.'
                            : 'Plata a fost trimisă către Stripe. Actualizăm statusul în câteva secunde.'
                        );
                      } catch {
                        setPaymentNotice('Plata a fost trimisă către Stripe. Actualizăm statusul în câteva secunde.');
                      }

                      await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ['client-ride-payment', paymentRide.id] }),
                        queryClient.invalidateQueries({ queryKey: ['client-rides'] }),
                        queryClient.invalidateQueries({ queryKey: ['client-invoices'] }),
                      ]);
                    }}
                  />
                </>
              )}
            </>
          ) : (
            <div className="empty-state">Nu există încă o cursă finalizată eligibilă pentru checkout cu cardul.</div>
          )}
        </article>

        <article className="panel">
          <h2>Evaluare cursă</h2>
          {pendingRatingRide ? (
            <>
              <div className="rating-summary-card">
                <strong>{pendingRatingRide.pickupAddress}</strong>
                <div className="muted">{pendingRatingRide.dropoffAddress}</div>
                <div className="muted">Finalizată la {formatDateTime(pendingRatingRide.completedAt)}</div>
              </div>

              <div className="field">
                <label>Scor</label>
                <div className="rating-score-row">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      className={score === ratingDraft.score ? 'rating-score-button active' : 'rating-score-button'}
                      onClick={() => setRatingDraft((current) => ({ ...current, score: score as RideRatingScore }))}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="rating-comment">Comentariu</label>
                <textarea
                  id="rating-comment"
                  rows={3}
                  value={ratingDraft.comment}
                  onChange={(event) => setRatingDraft((current) => ({ ...current, comment: event.target.value }))}
                  placeholder="Cum a fost experiența?"
                />
              </div>

              {submitRatingMutation.error instanceof Error ? (
                <div className="error-box">{submitRatingMutation.error.message}</div>
              ) : null}
              {ratingNotice ? <div className="info-box">{ratingNotice}</div> : null}

              <button className="primary-button" disabled={submitRatingMutation.isPending} onClick={() => submitRatingMutation.mutate()}>
                {submitRatingMutation.isPending ? 'Se salvează...' : 'Trimite evaluarea'}
              </button>
            </>
          ) : (
            <div className="empty-state">Nu ai curse finalizate care așteaptă evaluare.</div>
          )}
        </article>

        <article className="panel">
          <h2>Istoric curse</h2>
          {ridesQuery.isPending ? (
            <div className="empty-state">Se încarcă istoricul...</div>
          ) : (
            <div className="list">
              {(ridesQuery.data ?? []).map((ride) => (
                <div key={ride.id} className="list-item">
                  <div>
                    <strong>{ride.pickupAddress}</strong>
                    <div className="muted">{ride.dropoffAddress}</div>
                    {ride.id === paymentRide?.id ? <div className="payment-pill">Checkout card disponibil</div> : null}
                    {ride.ratingScore ? <div className="rating-pill">Evaluare: {ride.ratingScore}/5</div> : null}
                  </div>
                  <div className="list-meta">
                    <span>{statusLabels[ride.status] ?? ride.status}</span>
                    <span>{formatMoney(ride.price)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="panel">
          <h2>Facturi</h2>
          {invoicesQuery.isPending ? (
            <div className="empty-state">Se încarcă facturile...</div>
          ) : (invoicesQuery.data ?? []).length === 0 ? (
            <div className="empty-state">Nu există încă facturi emise.</div>
          ) : (
            <div className="list">
              {invoicesQuery.data?.map((invoice) => (
                <div key={invoice.id} className="list-item">
                  <div>
                    <strong>{invoice.invoiceNumber}</strong>
                    <div className="muted">{invoice.status}</div>
                  </div>
                  <div className="list-meta">
                    <span>{formatMoney(invoice.total)}</span>
                    {invoice.pdfUrl ? (
                      <a href={invoice.pdfUrl} target="_blank" rel="noreferrer" className="inline-link">
                        PDF
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </main>
  );
};

const ClientRuntime = () => {
  const session = useAuthStore((state) => state.session);

  if (!session) {
    return <LoginScreen />;
  }

  return <ClientWorkspace />;
};

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <ClientRuntime />
  </QueryClientProvider>
);

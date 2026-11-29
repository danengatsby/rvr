import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ClientAppConfig, ClientRideRecord, ClientSavedAddressRecord } from '@taxi/shared';
import { AddressAutocomplete, type AddressValue } from '@/components/AddressAutocomplete';
import { CardHoldForm } from '@/features/payments/CardHoldForm';
import { savePendingCardOrder, clearPendingCardOrder } from '@/features/order/pendingCardOrder';
import { formatDistance, formatMoney } from '@/lib/format';
import { apiService, type RideRouteInput } from '@/services/api';

type OrderScreenProps = {
  config: ClientAppConfig;
  savedAddresses: ClientSavedAddressRecord[];
  onOrdered: (ride: ClientRideRecord) => void;
};

type PaymentChoice = 'CASH' | 'CARD';

const EMPTY: AddressValue = { address: '' };
const MIN_ADDRESS_LENGTH = 5;

const hasCoordinates = (value: AddressValue) => typeof value.lat === 'number' && typeof value.lng === 'number';

const toRoute = (pickup: AddressValue, dropoff: AddressValue, promoCode: string): RideRouteInput => ({
  pickupAddress: pickup.address.trim(),
  dropoffAddress: dropoff.address.trim(),
  pickupLat: pickup.lat,
  pickupLng: pickup.lng,
  dropoffLat: dropoff.lat,
  dropoffLng: dropoff.lng,
  promoCode: promoCode.trim().length >= 3 ? promoCode.trim() : undefined,
});

/** "Where to?" → price → confirm. The fare is always shown before the order can be placed. */
export const OrderScreen = ({ config, savedAddresses, onOrdered }: OrderScreenProps) => {
  const [pickup, setPickup] = useState<AddressValue>(EMPTY);
  const [dropoff, setDropoff] = useState<AddressValue>(EMPTY);
  const [paymentMethod, setPaymentMethod] = useState<PaymentChoice>('CASH');
  const [notes, setNotes] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [showExtras, setShowExtras] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [freeTextEstimateKey, setFreeTextEstimateKey] = useState<string | null>(null);
  const [cardHold, setCardHold] = useState<{ clientSecret: string; amount: number } | null>(null);

  const route = toRoute(pickup, dropoff, promoCode);
  const routeKey = JSON.stringify(route);
  const bothPlaced = hasCoordinates(pickup) && hasCoordinates(dropoff);
  const bothTyped = route.pickupAddress.length >= MIN_ADDRESS_LENGTH && route.dropoffAddress.length >= MIN_ADDRESS_LENGTH;
  // Picked addresses are priced right away; typed ones on request, to avoid a quote per keystroke.
  const estimateEnabled = bothPlaced || (bothTyped && freeTextEstimateKey === routeKey);

  const estimateQuery = useQuery({
    queryKey: ['client-estimate', routeKey],
    queryFn: () => apiService.getPriceEstimate(route),
    enabled: estimateEnabled,
    staleTime: 60_000,
    retry: false,
  });
  const estimate = estimateEnabled ? estimateQuery.data : undefined;

  const createRideMutation = useMutation({
    mutationFn: (paymentIntentId?: string) =>
      apiService.createRide({
        ...route,
        notes: notes.trim() || undefined,
        paymentMethod,
        paymentIntentId,
      }),
    onSuccess: (ride) => {
      clearPendingCardOrder();
      setCardHold(null);
      onOrdered(ride);
    },
  });

  const preauthMutation = useMutation({
    mutationFn: () => apiService.preauthorizeCard(route),
    onSuccess: (hold) => {
      savePendingCardOrder({ route, notes: notes.trim() || undefined });
      setCardHold({ clientSecret: hold.clientSecret, amount: hold.amount });
    },
  });

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocationMessage('Telefonul nu permite aflarea locației. Scrie adresa.');
      return;
    }

    setIsLocating(true);
    setLocationMessage('');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const place = await apiService.reverseGeocode(position.coords.latitude, position.coords.longitude);
          setPickup({ address: place.address, lat: place.lat, lng: place.lng });
        } catch (error) {
          setLocationMessage(error instanceof Error ? error.message : 'Nu am putut afla adresa.');
        } finally {
          setIsLocating(false);
        }
      },
      (error) => {
        setIsLocating(false);
        setLocationMessage(
          error.code === error.PERMISSION_DENIED
            ? 'Ai refuzat accesul la locație. Îl poți permite din setările browserului sau scrie adresa.'
            : 'Nu am putut afla locația. Scrie adresa.'
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  };

  const applySaved = (saved: ClientSavedAddressRecord) => {
    const value = { address: saved.address, lat: saved.lat, lng: saved.lng };

    if (!pickup.address.trim()) {
      setPickup(value);
    } else {
      setDropoff(value);
    }

    void apiService.useSavedAddress(saved.id).catch(() => undefined);
  };

  const usesCardHold = paymentMethod === 'CARD' && config.cardPreauthEnabled && Boolean(config.stripePublishableKey);
  const orderError =
    (createRideMutation.error instanceof Error && createRideMutation.error.message) ||
    (preauthMutation.error instanceof Error && preauthMutation.error.message) ||
    '';

  if (cardHold && config.stripePublishableKey) {
    return (
      <section className="card">
        <h2>Plata cu cardul</h2>
        <CardHoldForm
          publishableKey={config.stripePublishableKey}
          clientSecret={cardHold.clientSecret}
          amount={cardHold.amount}
          onAuthorized={(paymentIntentId) => createRideMutation.mutate(paymentIntentId)}
          onCancel={() => {
            clearPendingCardOrder();
            setCardHold(null);
          }}
        />
        {createRideMutation.isPending ? <div className="info-box">Se trimite comanda...</div> : null}
        {orderError ? <div className="error-box">{orderError}</div> : null}
      </section>
    );
  }

  return (
    <form
      className="order"
      onSubmit={(event) => {
        event.preventDefault();

        if (!estimate) {
          return;
        }

        if (usesCardHold) {
          preauthMutation.mutate();
        } else {
          createRideMutation.mutate(undefined);
        }
      }}
    >
      <section className="card order-route">
        <h1 className="order-title">Unde mergi?</h1>

        <div className="field">
          <div className="field-row">
            <label htmlFor="pickup">De unde</label>
            <button type="button" className="text-button" onClick={useMyLocation} disabled={isLocating}>
              {isLocating ? 'Se caută...' : '◎ Locația mea'}
            </button>
          </div>
          <AddressAutocomplete
            id="pickup"
            value={pickup}
            onChange={setPickup}
            search={apiService.searchPlaces}
            resolve={apiService.resolvePlace}
            placeholder="Adresa de unde te luăm"
          />
          {locationMessage ? <span className="hint hint-warning">{locationMessage}</span> : null}
        </div>

        <div className="field">
          <label htmlFor="dropoff">Unde</label>
          <AddressAutocomplete
            id="dropoff"
            value={dropoff}
            onChange={setDropoff}
            search={apiService.searchPlaces}
            resolve={apiService.resolvePlace}
            placeholder="Destinația"
          />
        </div>

        {savedAddresses.length > 0 ? (
          <div className="chips" aria-label="Adrese salvate">
            {savedAddresses.slice(0, 6).map((saved) => (
              <button key={saved.id} type="button" className="chip" onClick={() => applySaved(saved)} title={saved.address}>
                ★ {saved.label}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {bothTyped || bothPlaced ? (
        <section className="card order-review">
          {estimate ? (
            <div className="price-line">
              <strong>{formatMoney(estimate.price)}</strong>
              <span className="muted">
                {formatDistance(estimate.distanceKm)} · aprox. {estimate.durationMin} min
              </span>
            </div>
          ) : estimateQuery.isFetching ? (
            <div className="price-line muted">Calculăm prețul...</div>
          ) : estimateQuery.error instanceof Error && estimateEnabled ? (
            <div className="error-box">{estimateQuery.error.message}</div>
          ) : !bothPlaced ? (
            <button type="button" className="secondary-button" onClick={() => setFreeTextEstimateKey(routeKey)}>
              Vezi prețul
            </button>
          ) : null}

          <div className="field">
            <span className="field-label">Plătești</span>
            <div className="segmented" role="radiogroup" aria-label="Metoda de plată">
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'CASH'}
                className={paymentMethod === 'CASH' ? 'segment segment-active' : 'segment'}
                onClick={() => setPaymentMethod('CASH')}
              >
                Cash
              </button>
              {config.cardPaymentsEnabled ? (
                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'CARD'}
                  className={paymentMethod === 'CARD' ? 'segment segment-active' : 'segment'}
                  onClick={() => setPaymentMethod('CARD')}
                >
                  Card
                </button>
              ) : null}
            </div>
            {paymentMethod === 'CARD' ? (
              <span className="hint">
                {usesCardHold
                  ? 'Suma se blochează pe card acum și se încasează la finalul cursei.'
                  : 'Plătești cu cardul în aplicație, la finalul cursei.'}
              </span>
            ) : (
              <span className="hint">Plătești șoferului la final.</span>
            )}
          </div>

          {showExtras ? (
            <>
              <div className="field">
                <label htmlFor="notes">Mesaj pentru șofer</label>
                <textarea
                  id="notes"
                  rows={2}
                  maxLength={300}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Ex: sunt la intrarea B, am un bagaj mare"
                />
              </div>
              <div className="field">
                <label htmlFor="promo">Cod promoțional</label>
                <input id="promo" value={promoCode} onChange={(event) => setPromoCode(event.target.value)} autoCapitalize="characters" />
              </div>
            </>
          ) : (
            <button type="button" className="text-button" onClick={() => setShowExtras(true)}>
              + Mesaj pentru șofer sau cod promoțional
            </button>
          )}

          {orderError ? <div className="error-box">{orderError}</div> : null}

          <button
            type="submit"
            className="primary-button order-submit"
            disabled={!estimate || createRideMutation.isPending || preauthMutation.isPending}
          >
            {createRideMutation.isPending || preauthMutation.isPending
              ? 'Se trimite...'
              : estimate
                ? `Comandă · ${formatMoney(estimate.price)}`
                : 'Comandă'}
          </button>
        </section>
      ) : null}
    </form>
  );
};

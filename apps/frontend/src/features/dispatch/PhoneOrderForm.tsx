import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dispatcherRideCreateSchema, normalizePhoneNumber, type DispatcherRideCreateSchema } from '@taxi/shared';
import { AddressAutocomplete, type AddressValue } from '@/components/shared/AddressAutocomplete';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { useDebounce } from '@/hooks/useDebounce';
import { apiService } from '@/services/api';
import type { Ride } from '@/types/ride.types';

type PhoneOrderFormProps = {
  onCreate: (payload: DispatcherRideCreateSchema) => Promise<Ride>;
};

type PaymentChoice = NonNullable<DispatcherRideCreateSchema['paymentMethod']>;

const PAYMENT_CHOICES: Array<{ value: PaymentChoice; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'VOUCHER', label: 'Voucher' },
];

const EMPTY_ADDRESS: AddressValue = { address: '' };
const MIN_PHONE_DIGITS = 9;

const formatMoney = (value: number) =>
  new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 2 }).format(value);

const hasCoordinates = (value: AddressValue) => typeof value.lat === 'number' && typeof value.lng === 'number';

type FieldErrors = Partial<Record<keyof DispatcherRideCreateSchema, string>>;

/**
 * Keyboard-first phone order: the caller's number comes first, so a returning client's name and
 * usual addresses appear before the dispatcher has to type them.
 */
export const PhoneOrderForm = ({ onCreate }: PhoneOrderFormProps) => {
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const [phone, setPhone] = useState('');
  const [clientName, setClientName] = useState('');
  const [pickup, setPickup] = useState<AddressValue>(EMPTY_ADDRESS);
  const [dropoff, setDropoff] = useState<AddressValue>(EMPTY_ADDRESS);
  const [paymentMethod, setPaymentMethod] = useState<PaymentChoice>('CASH');
  const [notes, setNotes] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [showPromo, setShowPromo] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const debouncedPhone = useDebounce(phone, 400);
  const phoneDigits = debouncedPhone.replace(/\D/g, '');
  const lookupQuery = useQuery({
    queryKey: ['dispatch', 'client-lookup', normalizePhoneNumber(debouncedPhone)],
    queryFn: () => apiService.lookupClient(debouncedPhone),
    enabled: phoneDigits.length >= MIN_PHONE_DIGITS,
    staleTime: 60_000,
    retry: false,
  });
  const knownClient = lookupQuery.data?.client ?? null;
  const recentPlaces = lookupQuery.data?.recentPlaces ?? [];

  // A returning client's name is filled in, unless the dispatcher already typed one.
  useEffect(() => {
    if (knownClient?.name && !clientName) {
      setClientName(knownClient.name);
    }
  }, [knownClient?.name]);

  const canEstimate = hasCoordinates(pickup) && hasCoordinates(dropoff);
  const estimateQuery = useQuery({
    queryKey: ['dispatch', 'estimate', pickup.lat, pickup.lng, dropoff.lat, dropoff.lng, promoCode.trim()],
    queryFn: () =>
      apiService.estimatePrice({
        pickupAddress: pickup.address,
        dropoffAddress: dropoff.address,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
        promoCode: promoCode.trim().length >= 3 ? promoCode.trim() : undefined,
      }),
    enabled: canEstimate,
    staleTime: 60_000,
    retry: false,
  });

  const applyRecentPlace = (place: AddressValue) => {
    if (!pickup.address.trim()) {
      setPickup(place);
    } else {
      setDropoff(place);
    }
  };

  const reset = () => {
    setPhone('');
    setClientName('');
    setPickup(EMPTY_ADDRESS);
    setDropoff(EMPTY_ADDRESS);
    setPaymentMethod('CASH');
    setNotes('');
    setPromoCode('');
    setShowPromo(false);
    setFieldErrors({});
    phoneInputRef.current?.focus();
  };

  const submit = async () => {
    setSubmitError('');
    setSuccessMessage('');

    const parsed = dispatcherRideCreateSchema.safeParse({
      clientPhone: phone,
      clientName,
      pickupAddress: pickup.address.trim(),
      pickupLat: pickup.lat,
      pickupLng: pickup.lng,
      dropoffAddress: dropoff.address.trim(),
      dropoffLat: dropoff.lat,
      dropoffLng: dropoff.lng,
      paymentMethod,
      promoCode,
      notes,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors(
        Object.fromEntries(Object.entries(flattened).map(([field, messages]) => [field, messages?.[0]])) as FieldErrors
      );
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const ride = await onCreate(parsed.data);
      setSuccessMessage(
        ride.driverName
          ? `Cursa a fost trimisă lui ${ride.driverName}.`
          : 'Cursa a fost creată și așteaptă un șofer disponibil.'
      );
      reset();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Nu am putut crea cursa.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      className="phone-order"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="phone-order-column">
        <div className="field">
          <label htmlFor="order-phone">Telefonul clientului</label>
          <Input
            id="order-phone"
            ref={phoneInputRef}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="07xx xxx xxx"
            value={phone}
            autoFocus
            onChange={(event) => setPhone(event.target.value)}
          />
          {fieldErrors.clientPhone ? <span className="field-error">{fieldErrors.clientPhone}</span> : null}
          {lookupQuery.isFetching ? <span className="field-hint">Se caută clientul...</span> : null}
          {lookupQuery.data && !lookupQuery.isFetching ? (
            <span className={knownClient ? 'client-badge client-badge-known' : 'client-badge'}>
              {knownClient ? `Client cunoscut${knownClient.name ? `: ${knownClient.name}` : ''}` : 'Client nou'}
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="order-name">Nume (opțional)</label>
          <Input
            id="order-name"
            autoComplete="off"
            value={clientName}
            onChange={(event) => setClientName(event.target.value)}
          />
          {fieldErrors.clientName ? <span className="field-error">{fieldErrors.clientName}</span> : null}
        </div>

        {recentPlaces.length > 0 ? (
          <div className="field">
            <span className="field-label">Adresele clientului</span>
            <div className="recent-places">
              {recentPlaces.map((place) => (
                <button
                  key={place.address}
                  type="button"
                  className="recent-place"
                  title={place.address}
                  onClick={() => applyRecentPlace({ address: place.address, lat: place.lat, lng: place.lng })}
                >
                  {place.label ? <strong>{place.label}</strong> : null}
                  <span>{place.address}</span>
                </button>
              ))}
            </div>
            <span className="field-hint">Un clic completează ridicarea, al doilea destinația.</span>
          </div>
        ) : null}
      </div>

      <div className="phone-order-column">
        <div className="field">
          <label htmlFor="order-pickup">De unde</label>
          <AddressAutocomplete
            id="order-pickup"
            value={pickup}
            onChange={setPickup}
            search={apiService.searchPlaces}
            resolve={apiService.resolvePlace}
            placeholder="Strada, numărul sau un loc cunoscut"
          />
          {fieldErrors.pickupAddress ? <span className="field-error">{fieldErrors.pickupAddress}</span> : null}
        </div>

        <div className="field">
          <label htmlFor="order-dropoff">Unde</label>
          <AddressAutocomplete
            id="order-dropoff"
            value={dropoff}
            onChange={setDropoff}
            search={apiService.searchPlaces}
            resolve={apiService.resolvePlace}
            placeholder="Destinația"
          />
          {fieldErrors.dropoffAddress ? <span className="field-error">{fieldErrors.dropoffAddress}</span> : null}
        </div>

        <div className="field">
          <span className="field-label">Plata</span>
          <div className="segmented" role="radiogroup" aria-label="Metoda de plată">
            {PAYMENT_CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                role="radio"
                aria-checked={paymentMethod === choice.value}
                className={paymentMethod === choice.value ? 'segmented-option segmented-option-active' : 'segmented-option'}
                onClick={() => setPaymentMethod(choice.value)}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="order-notes">Pentru șofer (opțional)</label>
          <Textarea
            id="order-notes"
            rows={2}
            maxLength={300}
            placeholder="Ex: intrarea B, bagaj mare, scaun pentru copil"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          {fieldErrors.notes ? <span className="field-error">{fieldErrors.notes}</span> : null}
        </div>

        {showPromo ? (
          <div className="field">
            <label htmlFor="order-promo">Cod promoțional</label>
            <Input id="order-promo" value={promoCode} onChange={(event) => setPromoCode(event.target.value)} />
            {fieldErrors.promoCode ? <span className="field-error">{fieldErrors.promoCode}</span> : null}
          </div>
        ) : (
          <button type="button" className="link-like" onClick={() => setShowPromo(true)}>
            + Cod promoțional
          </button>
        )}

        <div className="order-summary" aria-live="polite">
          {!canEstimate ? (
            <span className="muted">Alege adresele din listă ca să vezi prețul.</span>
          ) : estimateQuery.isFetching ? (
            <span className="muted">Se calculează prețul...</span>
          ) : estimateQuery.data ? (
            <>
              <strong>{formatMoney(estimateQuery.data.price)}</strong>
              <span>
                {estimateQuery.data.distanceKm.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} km · {estimateQuery.data.durationMin} min
              </span>
            </>
          ) : estimateQuery.error instanceof Error ? (
            <span className="field-error">{estimateQuery.error.message}</span>
          ) : null}
        </div>

        {submitError ? (
          <div className="field-error" role="alert">
            {submitError}
          </div>
        ) : null}
        {successMessage ? (
          <div className="order-success" role="status">
            {successMessage}
          </div>
        ) : null}

        <div className="phone-order-actions">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Se trimite...' : 'Trimite cursa'}
          </Button>
          <Button type="button" variant="ghost" onClick={reset} disabled={isSubmitting}>
            Golește
          </Button>
        </div>
      </div>
    </form>
  );
};

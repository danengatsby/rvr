import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ClientAppConfig, ClientRideRecord, RideRatingScore } from '@taxi/shared';
import { PaymentCheckout } from '@/features/payments/PaymentCheckout';
import { formatDateTime, formatMoney } from '@/lib/format';
import { apiService } from '@/services/api';

type FinishedRideCardProps = {
  ride: ClientRideRecord;
  config: ClientAppConfig;
  receiptEmail?: string;
  onDone: () => void;
  onDismiss: () => void;
};

const SCORES: RideRatingScore[] = [1, 2, 3, 4, 5];
const SCORE_LABELS: Record<RideRatingScore, string> = {
  1: 'Foarte slab',
  2: 'Slab',
  3: 'OK',
  4: 'Bine',
  5: 'Excelent',
};

const CardPaymentStatus = ({ ride, config, receiptEmail, onDone }: Omit<FinishedRideCardProps, 'onDismiss'>) => {
  const paymentQuery = useQuery({
    queryKey: ['client-ride-payment', ride.id],
    queryFn: () => apiService.getRidePayment(ride.id),
    refetchInterval: (query) => (query.state.data?.status === 'COMPLETED' ? false : 8_000),
  });
  const payment = paymentQuery.data;

  if (paymentQuery.isPending) {
    return <p className="muted">Verificăm plata...</p>;
  }

  if (payment?.status === 'COMPLETED') {
    return (
      <div className="info-box">
        Plătit cu cardul.{' '}
        {payment.receiptUrl ? (
          <a className="inline-link" href={payment.receiptUrl} target="_blank" rel="noreferrer">
            Vezi chitanța
          </a>
        ) : null}
      </div>
    );
  }

  // The fare was held on the card at order time and is being captured automatically.
  if (payment?.stripeStatus === 'requires_capture' || payment?.stripeStatus === 'succeeded') {
    return <div className="info-box">Plata cu cardul se finalizează automat. Nu trebuie să faci nimic.</div>;
  }

  if (!config.stripePublishableKey) {
    return <div className="info-box">Plata cu cardul nu este disponibilă acum. Plătește șoferului sau contactează dispeceratul.</div>;
  }

  return (
    <div className="stack">
      {payment?.status === 'FAILED' ? (
        <div className="error-box">{payment.failureReason ?? 'Plata anterioară nu a reușit. Încearcă din nou.'}</div>
      ) : null}
      <PaymentCheckout
        publishableKey={config.stripePublishableKey}
        rideId={ride.id}
        amount={ride.price}
        defaultReceiptEmail={receiptEmail}
        onSuccess={() => {
          void apiService
            .syncRidePayment(ride.id)
            .catch(() => undefined)
            .finally(() => {
              void paymentQuery.refetch();
              onDone();
            });
        }}
      />
    </div>
  );
};

/** Shown after a ride ends: what was paid and a quick rating. */
export const FinishedRideCard = ({ ride, config, receiptEmail, onDone, onDismiss }: FinishedRideCardProps) => {
  const [score, setScore] = useState<RideRatingScore | null>(null);
  const [comment, setComment] = useState('');
  const ratingMutation = useMutation({
    mutationFn: () => apiService.submitRideRating(ride.id, { score: score!, comment: comment.trim() || undefined }),
    onSuccess: onDone,
  });
  const needsRating = !ride.ratingScore && Boolean(ride.driverId);

  return (
    <section className="card finished-card">
      <div className="finished-head">
        <div>
          <h2>Cursă finalizată</h2>
          <span className="muted">
            {formatDateTime(ride.completedAt)} · {ride.dropoffAddress}
          </span>
        </div>
        <div className="finished-side">
          <strong className="finished-price">{formatMoney(ride.price)}</strong>
          <button type="button" className="text-button" onClick={onDismiss} aria-label="Închide">
            Închide
          </button>
        </div>
      </div>

      {ride.paymentMethod === 'CARD' ? (
        <CardPaymentStatus ride={ride} config={config} receiptEmail={receiptEmail} onDone={onDone} />
      ) : (
        <p className="muted">Ai plătit {ride.paymentMethod === 'CASH' ? 'cash, la șofer' : 'conform metodei alese'}.</p>
      )}

      {needsRating ? (
        <div className="rating">
          <span className="field-label">Cum a fost cursa{ride.driverName ? ` cu ${ride.driverName}` : ''}?</span>
          <div className="stars" role="radiogroup" aria-label="Nota">
            {SCORES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={score === value}
                aria-label={`${value} din 5 – ${SCORE_LABELS[value]}`}
                className={score !== null && value <= score ? 'star star-on' : 'star'}
                onClick={() => setScore(value)}
              >
                ★
              </button>
            ))}
          </div>
          {score ? <span className="hint">{SCORE_LABELS[score]}</span> : null}
          {score ? (
            <textarea
              rows={2}
              maxLength={500}
              placeholder={score <= 3 ? 'Ce n-a mers bine?' : 'Un gând pentru șofer (opțional)'}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          ) : null}
          {ratingMutation.error instanceof Error ? <div className="error-box">{ratingMutation.error.message}</div> : null}
          <div className="actions-row">
            <button
              type="button"
              className="primary-button"
              disabled={!score || ratingMutation.isPending}
              onClick={() => ratingMutation.mutate()}
            >
              {ratingMutation.isPending ? 'Se trimite...' : 'Trimite nota'}
            </button>
            <button type="button" className="ghost-button" onClick={onDismiss}>
              Nu acum
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
};

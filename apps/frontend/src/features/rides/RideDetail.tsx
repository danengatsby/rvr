import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { buildAbsoluteTrackingUrl, buildPaymentCompleteRoutePath } from '@/app/router/routeMeta';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PaymentCheckout } from '@/features/rides/PaymentCheckout';
import { publicTrackingCopy } from '@/features/tracking/trackingUi';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Ride } from '@/types/ride.types';
import { getErrorMessage } from '@/utils/errors';
import { formatCurrency, formatDate, formatDistance } from '@/utils/formatters';

type RideDetailProps = {
  ride?: Ride | null;
};

const paymentStatusLabels: Record<string, string> = {
  PENDING: 'În așteptare',
  COMPLETED: 'Plătită',
  FAILED: 'Eșuată',
  REFUNDED: 'Rambursată',
};

const paymentStatusClassNames: Record<string, string> = {
  PENDING: 'payment-status-pending',
  COMPLETED: 'payment-status-completed',
  FAILED: 'payment-status-failed',
  REFUNDED: 'payment-status-refunded',
};

const ratingOptions = [1, 2, 3, 4, 5] as const;

const rideSupportsTracking = (rideStatus: Ride['status']) =>
  rideStatus === 'PENDING' || rideStatus === 'ASSIGNED' || rideStatus === 'DRIVER_ON_WAY' || rideStatus === 'IN_PROGRESS';

export const RideDetail = ({ ride }: RideDetailProps) => {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackingLink, setTrackingLink] = useState('');
  const [trackingMessage, setTrackingMessage] = useState('');
  const [ratingScore, setRatingScore] = useState<number>(0);
  const [ratingComment, setRatingComment] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const paymentQuery = useQuery({
    queryKey: ride?.id ? queryKeys.rides.payment(ride.id) : queryKeys.rides.all,
    queryFn: () => apiService.getRidePayment(ride!.id),
    enabled: Boolean(ride?.id && ride.status === 'COMPLETED'),
    refetchInterval: ride?.status === 'COMPLETED' ? 15_000 : false,
  });

  const trackingLinkMutation = useMutation({
    mutationFn: (rideId: string) => apiService.getRideTrackingLink(rideId),
    onSuccess: async (result) => {
      const nextTrackingLink = buildAbsoluteTrackingUrl(window.location.origin, result.token);

      setTrackingLink(nextTrackingLink);

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(nextTrackingLink);
        setTrackingMessage('Linkul public de tracking a fost copiat în clipboard.');
        return;
      }

      setTrackingMessage('Linkul public de tracking a fost generat și poate fi copiat manual.');
    },
    onError: (error) => {
      setTrackingMessage(getErrorMessage(error, 'Nu am putut genera linkul public de tracking.'));
    },
  });

  const rideRatingMutation = useMutation({
    mutationFn: (payload: { rideId: string; score: number; comment?: string }) =>
      apiService.submitRideRating(payload.rideId, {
        score: payload.score,
        comment: payload.comment?.trim() || undefined,
      }),
    onSuccess: async (_rating, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.rides.listRoot() }),
        ride?.driverId
          ? queryClient.invalidateQueries({ queryKey: queryKeys.drivers.ratingSummary(ride.driverId) })
          : Promise.resolve(),
        ride?.driverId ? queryClient.invalidateQueries({ queryKey: queryKeys.drivers.ratings(ride.driverId) }) : Promise.resolve(),
      ]);
      setTrackingMessage('');
      setRatingScore(variables.score);
    },
  });

  useEffect(() => {
    trackingLinkMutation.reset();
    rideRatingMutation.reset();
    setTrackingLink('');
    setTrackingMessage('');
    setRatingScore(ride?.ratingScore ?? 0);
    setRatingComment(ride?.ratingComment ?? '');
  }, [ride?.id, ride?.ratingComment, ride?.ratingScore]);

  if (!ride) {
    return <div className="empty-state">Selectează o cursă pentru detalii complete.</div>;
  }

  const payment = paymentQuery.data;
  const canPay =
    ride.status === 'COMPLETED' && ride.price > 0 && payment?.status !== 'COMPLETED' && payment?.status !== 'REFUNDED';

  const handlePaymentSuccess = (clientSecret: string) => {
    setCheckoutOpen(false);
    void queryClient.invalidateQueries({ queryKey: queryKeys.rides.payment(ride.id) });
    navigate(
      buildPaymentCompleteRoutePath({
        rideId: ride.id,
        paymentIntentClientSecret: clientSecret,
      })
    );
  };

  return (
    <>
      <Card title={`Cursa ${ride.id}`} description={`${ride.pickupAddress} → ${ride.dropoffAddress}`}>
        <div className="panel-grid-2">
          <div>
            <strong>Status</strong>
            <div className="muted">{ride.status}</div>
          </div>
          <div>
            <strong>Șofer</strong>
            <div className="muted">{ride.driverName ?? 'Nealocat'}</div>
          </div>
          <div>
            <strong>Distanță</strong>
            <div className="muted">{formatDistance(ride.distanceKm)}</div>
          </div>
          <div>
            <strong>Durată</strong>
            <div className="muted">{ride.durationMin} min</div>
          </div>
          <div>
            <strong>Preț</strong>
            <div className="muted">{formatCurrency(ride.price)}</div>
          </div>
          <div>
            <strong>Promo</strong>
            <div className="muted">
              {ride.promoCode
                ? `${ride.promoCode} • -${formatCurrency(ride.promoDiscount ?? 0)}`
                : 'Fără discount aplicat'}
            </div>
          </div>
          <div>
            <strong>Creată la</strong>
            <div className="muted">{formatDate(ride.createdAt)}</div>
          </div>
          {ride.priceBeforeDiscount && ride.priceBeforeDiscount > ride.price ? (
            <div>
              <strong>Preț înainte de discount</strong>
              <div className="muted">{formatCurrency(ride.priceBeforeDiscount)}</div>
            </div>
          ) : null}
        </div>

        <div className="ride-detail-section">
          <div className="panel-header">
            <div>
              <h3>{publicTrackingCopy.title}</h3>
              <p className="muted">{publicTrackingCopy.description}</p>
            </div>
            {rideSupportsTracking(ride.status) ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => trackingLinkMutation.mutate(ride.id)}
                disabled={trackingLinkMutation.isPending}
              >
                {trackingLinkMutation.isPending ? 'Se generează...' : 'Generează link'}
              </Button>
            ) : null}
          </div>

          {rideSupportsTracking(ride.status) ? (
            <div className="stack">
              {trackingLink ? (
                <div className="tracking-link-box">
                  <input value={trackingLink} readOnly aria-label="Link tracking public" />
                  <a href={trackingLink} target="_blank" rel="noreferrer">
                    Deschide tracking
                  </a>
                </div>
              ) : (
                <div className="empty-state">{publicTrackingCopy.generatedLinkEmptyState}</div>
              )}
              {trackingMessage ? (
                <div className={trackingLinkMutation.isError ? 'field-error' : 'muted'}>{trackingMessage}</div>
              ) : null}
            </div>
          ) : (
            <div className="empty-state">{publicTrackingCopy.inactiveRideEmptyState}</div>
          )}
        </div>

        <div className="payment-section">
          <div className="panel-header">
            <div>
              <h3>Plată client</h3>
              <p className="muted">PaymentIntent Stripe și confirmare card pentru curse finalizate.</p>
            </div>
            {canPay ? (
              <button type="button" className="btn-primary" onClick={() => setCheckoutOpen(true)}>
                {payment?.status === 'FAILED' ? 'Reîncearcă plata' : 'Încasează cu cardul'}
              </button>
            ) : null}
          </div>

          {ride.status !== 'COMPLETED' ? (
            <div className="empty-state">Plata cu cardul devine disponibilă după ce cursa ajunge în status `COMPLETED`.</div>
          ) : paymentQuery.isPending ? (
            <div className="empty-state">Se încarcă statusul plății pentru această cursă...</div>
          ) : paymentQuery.isError ? (
            <div className="field-error">{getErrorMessage(paymentQuery.error, 'Nu am putut încărca detaliile plății.')}</div>
          ) : payment ? (
            <div className="payment-summary-grid">
              <div>
                <strong>Status</strong>
                <div>
                  <span className={`payment-status-chip ${paymentStatusClassNames[payment.status] ?? ''}`}>
                    {paymentStatusLabels[payment.status] ?? payment.status}
                  </span>
                </div>
              </div>
              <div>
                <strong>Metodă</strong>
                <div className="muted">{payment.method}</div>
              </div>
              <div>
                <strong>Sumă</strong>
                <div className="muted">{formatCurrency(payment.amount)}</div>
              </div>
              <div>
                <strong>Factura</strong>
                <div className="muted">{payment.invoiceNumber ?? 'Va fi generată după confirmarea plății'}</div>
              </div>
              <div>
                <strong>Achitată la</strong>
                <div className="muted">{payment.paidAt ? formatDate(payment.paidAt) : 'În așteptare'}</div>
              </div>
              <div>
                <strong>Chitanță</strong>
                <div className="muted">
                  {payment.receiptUrl ? (
                    <a href={payment.receiptUrl} target="_blank" rel="noreferrer">
                      Descarcă chitanța
                    </a>
                  ) : payment.receiptSentAt ? (
                    'Trimisă pe email'
                  ) : (
                    'Va fi disponibilă după confirmarea Stripe'
                  )}
                </div>
              </div>
              {payment.failureReason ? (
                <div className="payment-summary-full">
                  <strong>Motiv eșec</strong>
                  <div className="field-error">{payment.failureReason}</div>
                </div>
              ) : null}
              {payment.refundReason ? (
                <div className="payment-summary-full">
                  <strong>Motiv rambursare</strong>
                  <div className="muted">{payment.refundReason}</div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="empty-state">
              Înregistrarea de plată va fi inițializată la primul checkout. Poți porni PaymentIntent-ul direct din butonul de mai sus.
            </div>
          )}
        </div>

        <div className="ride-detail-section">
          <div className="panel-header">
            <div>
              <h3>Evaluare cursă</h3>
              <p className="muted">Scor intern 1-5 și comentariu pentru performanța șoferului pe această cursă.</p>
            </div>
          </div>

          {ride.status === 'COMPLETED' && ride.driverId ? (
            <div className="stack">
              <div className="ride-rating-stars" role="radiogroup" aria-label="Scor evaluare">
                {ratingOptions.map((score) => (
                  <button
                    key={score}
                    type="button"
                    className={`ride-rating-star ${ratingScore === score ? 'ride-rating-star-active' : ''}`.trim()}
                    onClick={() => setRatingScore(score)}
                  >
                    {score}
                  </button>
                ))}
              </div>
              <textarea
                className="field-textarea"
                rows={4}
                value={ratingComment}
                onChange={(event) => setRatingComment(event.target.value)}
                placeholder="Comentariu opțional despre experiența cursei și comportamentul șoferului."
              />
              <div className="panel-actions">
                <Button
                  type="button"
                  onClick={() =>
                    rideRatingMutation.mutate({
                      rideId: ride.id,
                      score: ratingScore,
                      comment: ratingComment,
                    })
                  }
                  disabled={ratingScore === 0 || rideRatingMutation.isPending}
                >
                  {rideRatingMutation.isPending
                    ? 'Se salvează...'
                    : ride.ratingScore
                      ? 'Actualizează evaluarea'
                      : 'Salvează evaluarea'}
                </Button>
              </div>
              {ride.ratingScore ? (
                <div className="muted">
                  Evaluarea curentă: {ride.ratingScore}/5 {ride.ratedAt ? `• salvată la ${formatDate(ride.ratedAt)}` : ''}
                </div>
              ) : null}
              {rideRatingMutation.isError ? (
                <div className="field-error">{getErrorMessage(rideRatingMutation.error, 'Nu am putut salva evaluarea.')}</div>
              ) : null}
              {rideRatingMutation.isSuccess ? <div className="muted">Evaluarea cursei a fost salvată.</div> : null}
            </div>
          ) : (
            <div className="empty-state">Evaluarea devine disponibilă după ce cursa este finalizată și are un șofer asociat.</div>
          )}
        </div>
      </Card>

      <PaymentCheckout
        open={checkoutOpen}
        rideId={ride.id}
        amount={ride.price}
        onClose={() => setCheckoutOpen(false)}
        onSuccess={handlePaymentSuccess}
      />
    </>
  );
};

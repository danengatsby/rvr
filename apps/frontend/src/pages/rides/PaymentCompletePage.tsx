import { useEffect, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPagePath, readPaymentCompleteRouteParams } from '@/app/router/routeMeta';
import { Card } from '@/components/ui/Card';
import { apiService } from '@/services/api';

const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

type PaymentCompletionStatus = 'loading' | 'success' | 'failed';

export const PaymentCompletePage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<PaymentCompletionStatus>('loading');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);

  useEffect(() => {
    const { paymentIntentClientSecret: clientSecret, rideId } = readPaymentCompleteRouteParams(searchParams);

    if (!clientSecret || !stripePromise) {
      setStatus('failed');
      return;
    }

    void stripePromise.then(async (stripe) => {
      if (!stripe) {
        setStatus('failed');
        return;
      }

      const { paymentIntent, error } = await stripe.retrievePaymentIntent(clientSecret);

      if (error || !paymentIntent) {
        setStatus('failed');
        return;
      }

      if (paymentIntent.status !== 'succeeded') {
        setStatus('failed');
        return;
      }

      if (rideId) {
        try {
          const payment = await apiService.getRidePayment(rideId);
          setReceiptUrl(payment?.receiptUrl ?? null);
        } catch {
          setReceiptUrl(null);
        }
      }

      setStatus('success');
    });
  }, [navigate, searchParams]);

  return (
    <AppPageShell>
      <div className="payment-complete-page">
        <Card
          className="payment-complete-card"
          title={status === 'success' ? 'Plată confirmată' : status === 'failed' ? 'Plata nu a fost confirmată' : 'Verificăm plata'}
          description={
            status === 'success'
              ? 'Tranzacția a fost confirmată de Stripe, iar chitanța a fost trimisă pe emailul introdus.'
              : status === 'failed'
                ? 'Plata nu a putut fi validată. Poți reveni în detaliul cursei pentru o nouă încercare.'
                : 'Așteptăm confirmarea finală a PaymentIntent-ului.'
          }
        >
          <div className="payment-complete-body">
            <div
              className={`payment-result-icon ${
                status === 'success' ? 'payment-result-icon-success' : status === 'failed' ? 'payment-result-icon-failed' : ''
              }`}
            >
              {status === 'success' ? '✓' : status === 'failed' ? '✕' : '…'}
            </div>

            <div className="payment-actions">
              {receiptUrl ? (
                <a className="btn-outline" href={receiptUrl} target="_blank" rel="noreferrer">
                  Descarcă chitanța
                </a>
              ) : null}
              <button type="button" className="btn-primary" onClick={() => navigate(getAppPagePath('rides'))}>
                Înapoi la curse
              </button>
            </div>
          </div>
        </Card>
      </div>
    </AppPageShell>
  );
};

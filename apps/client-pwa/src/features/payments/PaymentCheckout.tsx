import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { describeStripeError, getStripe, stripeAppearance } from '@/features/payments/stripe';
import { formatMoney } from '@/lib/format';
import { apiService } from '@/services/api';

type PaymentCheckoutProps = {
  publishableKey: string;
  rideId: string;
  amount: number;
  defaultReceiptEmail?: string;
  onSuccess: () => void;
};

const buildPaymentReturnUrl = (rideId: string) => {
  const url = new URL('/', window.location.origin);
  url.searchParams.set('rideId', rideId);
  return url.toString();
};

const CheckoutForm = ({ amount, rideId, onSuccess }: { amount: number; rideId: string; onSuccess: () => void }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!stripe || !elements) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
      confirmParams: { return_url: buildPaymentReturnUrl(rideId) },
    });

    if (error) {
      setErrorMessage(describeStripeError(error));
      setIsSubmitting(false);
      return;
    }

    if (paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') {
      onSuccess();
      return;
    }

    setIsSubmitting(false);
  };

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <PaymentElement options={{ layout: 'tabs' }} />
      {errorMessage ? <div className="error-box">{errorMessage}</div> : null}
      <button type="submit" className="primary-button" disabled={!stripe || isSubmitting}>
        {isSubmitting ? 'Se procesează...' : `Plătește ${formatMoney(amount)}`}
      </button>
    </form>
  );
};

/** Paying a finished card ride when the fare was not held on the card at order time. */
export const PaymentCheckout = ({ publishableKey, rideId, amount, defaultReceiptEmail, onSuccess }: PaymentCheckoutProps) => {
  const [receiptEmail, setReceiptEmail] = useState(defaultReceiptEmail ?? '');
  const createIntentMutation = useMutation({
    mutationFn: () => apiService.createPaymentIntent(rideId, receiptEmail.trim() || undefined),
  });
  const clientSecret = createIntentMutation.data?.clientSecret;

  if (!clientSecret) {
    return (
      <div className="stack">
        <div className="field">
          <label htmlFor="receipt-email">Email pentru chitanță (opțional)</label>
          <input
            id="receipt-email"
            type="email"
            autoComplete="email"
            value={receiptEmail}
            onChange={(event) => setReceiptEmail(event.target.value)}
            placeholder="nume@exemplu.ro"
          />
        </div>
        {createIntentMutation.error instanceof Error ? (
          <div className="error-box">{createIntentMutation.error.message}</div>
        ) : null}
        <button
          type="button"
          className="primary-button"
          onClick={() => createIntentMutation.mutate()}
          disabled={createIntentMutation.isPending}
        >
          {createIntentMutation.isPending ? 'Se pregătește plata...' : `Plătește ${formatMoney(amount)} cu cardul`}
        </button>
      </div>
    );
  }

  return (
    <Elements stripe={getStripe(publishableKey)} options={{ clientSecret, locale: 'ro', appearance: stripeAppearance }}>
      <CheckoutForm amount={amount} rideId={rideId} onSuccess={onSuccess} />
    </Elements>
  );
};

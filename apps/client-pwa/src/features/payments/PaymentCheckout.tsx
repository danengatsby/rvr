import { useEffect, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { apiService } from '@/services/api';

const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

type PaymentCheckoutProps = {
  rideId: string;
  amount: number;
  receiptEmail: string;
  onReceiptEmailChange: (value: string) => void;
  onSuccess: (clientSecret: string) => void;
};

type CheckoutFormProps = {
  amount: number;
  rideId: string;
  clientSecret: string;
  onSuccess: (clientSecret: string) => void;
};

const buildPaymentReturnUrl = (rideId: string) => {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set('rideId', rideId);
  return url.toString();
};

const CheckoutForm = ({ amount, rideId, clientSecret, onSuccess }: CheckoutFormProps) => {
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
      confirmParams: {
        return_url: buildPaymentReturnUrl(rideId),
      },
    });

    if (error) {
      setErrorMessage(
        error.type === 'card_error' || error.type === 'validation_error'
          ? error.message ?? 'Datele cardului nu sunt valide.'
          : 'A apărut o eroare la procesarea plății.'
      );
      setIsSubmitting(false);
      return;
    }

    if (paymentIntent?.status === 'succeeded') {
      onSuccess(paymentIntent.client_secret ?? clientSecret);
      return;
    }

    setIsSubmitting(false);
  };

  return (
    <form className="payment-checkout-form" onSubmit={handleSubmit}>
      <div className="payment-checkout-summary">
        <span>Total de plată</span>
        <strong>{amount.toFixed(2)} RON</strong>
      </div>

      <div className="payment-element-shell">
        <PaymentElement
          options={{
            layout: 'tabs',
          }}
        />
      </div>

      {errorMessage ? <div className="error-box">{errorMessage}</div> : null}

      <button type="submit" className="primary-button" disabled={!stripe || isSubmitting}>
        {isSubmitting ? 'Se procesează...' : `Plătește ${amount.toFixed(2)} RON`}
      </button>
    </form>
  );
};

export const PaymentCheckout = ({
  rideId,
  amount,
  receiptEmail,
  onReceiptEmailChange,
  onSuccess,
}: PaymentCheckoutProps) => {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [initializationError, setInitializationError] = useState<string | null>(null);

  const createIntentMutation = useMutation({
    mutationFn: () => apiService.createPaymentIntent(rideId, receiptEmail.trim() || undefined),
    onSuccess: (result) => {
      setClientSecret(result.clientSecret);
      setInitializationError(null);
    },
    onError: (error) => {
      setInitializationError(error instanceof Error ? error.message : 'Nu am putut inițializa plata Stripe.');
    },
  });

  useEffect(() => {
    setClientSecret(null);
    setInitializationError(null);
    createIntentMutation.reset();
  }, [rideId]);

  if (!stripePromise) {
    return (
      <div className="error-box">
        <code>VITE_STRIPE_PUBLISHABLE_KEY</code> nu este configurat. Checkout-ul Stripe nu poate fi încărcat.
      </div>
    );
  }

  return (
    <div className="payment-checkout-shell">
      {!clientSecret ? (
        <div className="payment-preflight">
          <p className="muted">
            Email pentru chitanță
            <span className="muted-inline"> opțional</span>.
          </p>

          <div className="field">
            <label htmlFor="receipt-email">Email pentru chitanță</label>
            <input
              id="receipt-email"
              type="email"
              value={receiptEmail}
              onChange={(event) => onReceiptEmailChange(event.target.value)}
              placeholder="client@example.com"
            />
          </div>

          {initializationError ? <div className="error-box">{initializationError}</div> : null}

          <button type="button" className="primary-button" onClick={() => createIntentMutation.mutate()} disabled={createIntentMutation.isPending}>
            {createIntentMutation.isPending ? 'Se inițializează...' : 'Continuă la plată'}
          </button>
        </div>
      ) : (
        <Elements
          stripe={stripePromise}
          options={{
            clientSecret,
            locale: 'ro',
            appearance: {
              theme: 'stripe',
              variables: {
                colorPrimary: '#1d9e75',
              },
            },
          }}
        >
          <CheckoutForm amount={amount} rideId={rideId} clientSecret={clientSecret} onSuccess={onSuccess} />
        </Elements>
      )}
    </div>
  );
};

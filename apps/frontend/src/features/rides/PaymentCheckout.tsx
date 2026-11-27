import { useEffect, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { buildAbsolutePaymentCompleteUrl } from '@/app/router/routeMeta';
import { Modal } from '@/components/ui/Modal';
import { apiService } from '@/services/api';
import { getErrorMessage } from '@/utils/errors';

const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : null;

type PaymentCheckoutProps = {
  open: boolean;
  rideId: string;
  amount: number;
  onClose: () => void;
  onSuccess: (clientSecret: string) => void;
};

type CheckoutFormProps = {
  amount: number;
  rideId: string;
  clientSecret: string;
  onClose: () => void;
  onSuccess: (clientSecret: string) => void;
};

const CheckoutForm = ({ amount, rideId, clientSecret, onClose, onSuccess }: CheckoutFormProps) => {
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
        return_url: buildAbsolutePaymentCompleteUrl(window.location.origin, { rideId }),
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
    <form className="checkout-form" onSubmit={handleSubmit}>
      <div className="checkout-summary">
        <span>Total de plată</span>
        <strong>{amount.toFixed(2)} RON</strong>
      </div>

      <div className="checkout-element">
        <PaymentElement
          options={{
            layout: 'tabs',
          }}
        />
      </div>

      {errorMessage ? <div className="field-error">{errorMessage}</div> : null}

      <div className="payment-actions">
        <button type="button" className="btn-outline" onClick={onClose}>
          Renunță
        </button>
        <button type="submit" className="btn-primary" disabled={!stripe || isSubmitting}>
          {isSubmitting ? 'Se procesează...' : `Plătește ${amount.toFixed(2)} RON`}
        </button>
      </div>
    </form>
  );
};

export const PaymentCheckout = ({ open, rideId, amount, onClose, onSuccess }: PaymentCheckoutProps) => {
  const [receiptEmail, setReceiptEmail] = useState('');
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [initializationError, setInitializationError] = useState<string | null>(null);

  const createIntentMutation = useMutation({
    mutationFn: (payload: { rideId: string; receiptEmail: string }) =>
      apiService.createPaymentIntent(payload.rideId, payload.receiptEmail),
    onSuccess: (result) => {
      setClientSecret(result.clientSecret);
      setInitializationError(null);
    },
    onError: (error) => {
      setInitializationError(getErrorMessage(error, 'Nu am putut inițializa plata Stripe.'));
    },
  });

  useEffect(() => {
    if (!open) {
      setClientSecret(null);
      setInitializationError(null);
      createIntentMutation.reset();
    }
  }, [createIntentMutation, open, rideId]);

  const handleInitialize = () => {
    setInitializationError(null);
    createIntentMutation.mutate({
      rideId,
      receiptEmail: receiptEmail.trim(),
    });
  };

  if (!stripePromise) {
    return (
      <Modal title="Plată indisponibilă" open={open} onClose={onClose}>
        <div className="field-error">
          <code>VITE_STRIPE_PUBLISHABLE_KEY</code> nu este configurat. Checkout-ul nu poate fi încărcat.
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Finalizează plata cu cardul" open={open} onClose={onClose}>
      <div className="payment-modal-content">
        {!clientSecret ? (
          <div className="checkout-preflight">
            <p className="muted">
              Introdu emailul pe care va fi trimisă chitanța și inițializează PaymentIntent-ul Stripe.
            </p>

            <label className="field">
              <span>Email pentru chitanță</span>
              <input
                className="input"
                type="email"
                value={receiptEmail}
                onChange={(event) => setReceiptEmail(event.target.value)}
                placeholder="client@example.com"
              />
            </label>

            {initializationError ? <div className="field-error">{initializationError}</div> : null}

            <div className="payment-actions">
              <button type="button" className="btn-outline" onClick={onClose}>
                Închide
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleInitialize}
                disabled={!receiptEmail.trim() || createIntentMutation.isPending}
              >
                {createIntentMutation.isPending ? 'Se inițializează...' : 'Continuă la plată'}
              </button>
            </div>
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
                  colorPrimary: '#0f766e',
                },
              },
            }}
          >
            <CheckoutForm
              amount={amount}
              rideId={rideId}
              clientSecret={clientSecret}
              onClose={onClose}
              onSuccess={onSuccess}
            />
          </Elements>
        )}
      </div>
    </Modal>
  );
};

import { useState, type FormEvent } from 'react';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { describeStripeError, getStripe, stripeAppearance } from '@/features/payments/stripe';
import { formatMoney } from '@/lib/format';

export const CARD_HOLD_RETURN_PARAM = 'cardHold';

type CardHoldFormProps = {
  publishableKey: string;
  clientSecret: string;
  amount: number;
  onAuthorized: (paymentIntentId: string) => void;
  onCancel: () => void;
};

const HoldForm = ({ amount, onAuthorized, onCancel }: Omit<CardHoldFormProps, 'publishableKey' | 'clientSecret'>) => {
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

    // Banks that require a redirect come back to "/?cardHold=1"; App finishes the order then.
    const returnUrl = new URL('/', window.location.origin);
    returnUrl.searchParams.set(CARD_HOLD_RETURN_PARAM, '1');
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
      confirmParams: { return_url: returnUrl.toString() },
    });

    if (error) {
      setErrorMessage(describeStripeError(error));
      setIsSubmitting(false);
      return;
    }

    if (paymentIntent?.status === 'requires_capture') {
      onAuthorized(paymentIntent.id);
      return;
    }

    setErrorMessage('Cardul nu a fost autorizat. Încearcă din nou sau alege plata cash.');
    setIsSubmitting(false);
  };

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <p className="muted">
        Blocăm {formatMoney(amount)} pe card. Suma se încasează doar la finalul cursei; dacă anulezi, se eliberează.
      </p>
      <PaymentElement options={{ layout: 'tabs' }} />
      {errorMessage ? <div className="error-box">{errorMessage}</div> : null}
      <button type="submit" className="primary-button" disabled={!stripe || isSubmitting}>
        {isSubmitting ? 'Se verifică cardul...' : `Confirmă și comandă · ${formatMoney(amount)}`}
      </button>
      <button type="button" className="ghost-button" onClick={onCancel} disabled={isSubmitting}>
        Înapoi
      </button>
    </form>
  );
};

/** Holds the fare on the card before a card ride is ordered (when pre-authorization is on). */
export const CardHoldForm = ({ publishableKey, clientSecret, ...props }: CardHoldFormProps) => (
  <Elements stripe={getStripe(publishableKey)} options={{ clientSecret, locale: 'ro', appearance: stripeAppearance }}>
    <HoldForm {...props} />
  </Elements>
);

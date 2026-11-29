import { loadStripe, type Stripe } from '@stripe/stripe-js';

const stripeByKey = new Map<string, Promise<Stripe | null>>();

/** Stripe.js for the key the server hands out at start-up (GET /api/client/config). */
export const getStripe = (publishableKey: string) => {
  let stripe = stripeByKey.get(publishableKey);

  if (!stripe) {
    stripe = loadStripe(publishableKey);
    stripeByKey.set(publishableKey, stripe);
  }

  return stripe;
};

export const stripeAppearance = {
  theme: 'stripe' as const,
  variables: {
    colorPrimary: '#0f766e',
    borderRadius: '12px',
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
};

export const describeStripeError = (error: { type?: string; message?: string }) =>
  error.type === 'card_error' || error.type === 'validation_error'
    ? error.message ?? 'Datele cardului nu sunt valide.'
    : 'A apărut o eroare la procesarea plății. Încearcă din nou.';

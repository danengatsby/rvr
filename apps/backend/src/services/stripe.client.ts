import Stripe from 'stripe';
import { env } from '@/config/env';

let stripeClient: Stripe | null = null;

export const getStripeClient = () => {
  if (stripeClient) {
    return stripeClient;
  }

  if (!env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }

  stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  return stripeClient;
};

export const getStripeWebhookSecret = () => {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
  }

  return env.STRIPE_WEBHOOK_SECRET;
};

export const stripeClientTesting = {
  setStripeClient(client: Stripe | null) {
    stripeClient = client;
  },
};

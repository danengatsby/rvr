import { paymentsController } from '@/modules/payments/payments.controller';

export const stripeWebhookHandler = paymentsController.webhook;

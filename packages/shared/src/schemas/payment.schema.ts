import { z } from 'zod';

export const createPaymentIntentSchema = z.object({
  rideId: z.string().uuid(),
  receiptEmail: z.string().trim().email('Emailul pentru chitanță este invalid.').optional(),
});

export const refundPaymentSchema = z.object({
  reason: z.string().trim().min(3, 'Motivul rambursării este obligatoriu.').max(300),
});

export type CreatePaymentIntentSchema = z.infer<typeof createPaymentIntentSchema>;
export type RefundPaymentSchema = z.infer<typeof refundPaymentSchema>;

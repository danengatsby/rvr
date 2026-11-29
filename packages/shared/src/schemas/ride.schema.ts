import { z } from 'zod';
import { RIDE_CANCEL_REASONS, RIDE_STATUSES } from '../constants/index.js';

// Form inputs submit "" for fields the user left empty; treat that as "not provided".
export const blankToUndefined = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export const optionalPromoCodeSchema = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .min(3, 'Codul promoțional trebuie să aibă minim 3 caractere.')
    .max(64, 'Codul promoțional poate avea maxim 64 de caractere.')
    .optional()
);

export const rideCreateSchema = z.object({
  pickupAddress: z.string().min(5, 'Adresa de ridicare este obligatorie.'),
  dropoffAddress: z.string().min(5, 'Adresa destinației este obligatorie.'),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  dropoffLat: z.number().min(-90).max(90).optional(),
  dropoffLng: z.number().min(-180).max(180).optional(),
  promoCode: optionalPromoCodeSchema,
  notes: z.preprocess(blankToUndefined, z.string().max(300, 'Notele pot avea maxim 300 de caractere.').optional()),
});

/** Phone orders: the dispatcher records who called, so the driver can reach them. */
export const dispatcherRideCreateSchema = rideCreateSchema.extend({
  clientPhone: z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .regex(/^[+\d][\d\s().-]{5,19}$/, 'Numărul de telefon nu este valid.')
      .optional()
  ),
  clientName: z.preprocess(
    blankToUndefined,
    z.string().trim().min(2, 'Numele trebuie să aibă minim 2 caractere.').max(120).optional()
  ),
  paymentMethod: z.enum(['CASH', 'CARD', 'VOUCHER']).optional(),
});

export const updateRideStatusSchema = z.object({
  status: z.enum(RIDE_STATUSES),
  cancelReason: z.enum(RIDE_CANCEL_REASONS).optional(),
});

export const assignRideSchema = z.object({
  driverId: z.string().uuid(),
});

export const reassignRideSchema = z.object({
  driverId: z.string().uuid(),
  reason: z.string().trim().min(3, 'Motivul reasignării este obligatoriu.').max(300),
});

export const cancelRideSchema = z.object({
  reason: z.enum(RIDE_CANCEL_REASONS),
  notes: z.string().trim().max(300).optional(),
});

export const rideRatingSchema = z.object({
  score: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export type RideCreateSchema = z.infer<typeof rideCreateSchema>;
export type DispatcherRideCreateSchema = z.infer<typeof dispatcherRideCreateSchema>;
export type UpdateRideStatusSchema = z.infer<typeof updateRideStatusSchema>;
export type AssignRideSchema = z.infer<typeof assignRideSchema>;
export type ReassignRideSchema = z.infer<typeof reassignRideSchema>;
export type CancelRideSchema = z.infer<typeof cancelRideSchema>;
export type RideRatingSchema = z.infer<typeof rideRatingSchema>;

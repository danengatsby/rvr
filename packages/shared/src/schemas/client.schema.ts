import { z } from 'zod';
import { PAYMENT_METHODS } from '../constants/index.js';
import { optionalPromoCodeSchema, rideCreateSchema } from './ride.schema.js';

export const sendClientOtpSchema = z.object({
  phone: z.string().trim().min(10).max(20),
});

export const verifyClientOtpSchema = z.object({
  phone: z.string().trim().min(10).max(20),
  code: z.string().trim().regex(/^\d{6}$/, 'Codul OTP trebuie să aibă 6 cifre.'),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email('Email invalid.').optional(),
});

export const clientPriceEstimateSchema = z.object({
  pickupAddress: z.string().trim().min(5),
  dropoffAddress: z.string().trim().min(5),
  pickupLat: z.coerce.number().min(-90).max(90).optional(),
  pickupLng: z.coerce.number().min(-180).max(180).optional(),
  dropoffLat: z.coerce.number().min(-90).max(90).optional(),
  dropoffLng: z.coerce.number().min(-180).max(180).optional(),
  promoCode: optionalPromoCodeSchema,
});

export const clientRideCreateSchema = rideCreateSchema.extend({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email('Email invalid.').optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  corporateAccountId: z.string().uuid().optional(),
  /** Stripe PaymentIntent already authorized for this ride (card pre-authorization). */
  paymentIntentId: z
    .string()
    .regex(/^pi_[A-Za-z0-9]+$/, 'Autorizarea cardului nu este validă.')
    .optional(),
});

export const placesAutocompleteQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
  sessionToken: z.string().uuid().optional(),
});

export const placeDetailsQuerySchema = z.object({
  sessionToken: z.string().uuid().optional(),
});

export const reverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const pushSubscriptionInputSchema = z.object({
  endpoint: z.string().url(),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export const clientSavedAddressCreateSchema = z.object({
  label: z.string().trim().min(2, 'Eticheta trebuie să aibă cel puțin 2 caractere.').max(80),
  address: z.string().trim().min(5, 'Adresa trebuie să aibă cel puțin 5 caractere.').max(255),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export type SendClientOtpSchema = z.infer<typeof sendClientOtpSchema>;
export type VerifyClientOtpSchema = z.infer<typeof verifyClientOtpSchema>;
export type ClientPriceEstimateSchema = z.infer<typeof clientPriceEstimateSchema>;
export type ClientRideCreateSchema = z.infer<typeof clientRideCreateSchema>;
export type ClientSavedAddressCreateSchema = z.infer<typeof clientSavedAddressCreateSchema>;
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInputSchema>;

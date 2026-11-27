import { z } from 'zod';
import { RIDE_CANCEL_REASONS, RIDE_STATUSES } from '../constants/index.js';

export const rideCreateSchema = z.object({
  pickupAddress: z.string().min(5, 'Adresa de ridicare este obligatorie.'),
  dropoffAddress: z.string().min(5, 'Adresa destinației este obligatorie.'),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  dropoffLat: z.number().min(-90).max(90).optional(),
  dropoffLng: z.number().min(-180).max(180).optional(),
  promoCode: z.string().trim().min(3).max(64).optional(),
  notes: z.string().max(300).optional(),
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
export type UpdateRideStatusSchema = z.infer<typeof updateRideStatusSchema>;
export type AssignRideSchema = z.infer<typeof assignRideSchema>;
export type ReassignRideSchema = z.infer<typeof reassignRideSchema>;
export type CancelRideSchema = z.infer<typeof cancelRideSchema>;
export type RideRatingSchema = z.infer<typeof rideRatingSchema>;

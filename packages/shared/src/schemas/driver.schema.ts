import { z } from 'zod';
import {
  DOCUMENT_STATUSES,
  DRIVER_AVATAR_MIME_TYPES,
  DRIVER_DOCUMENT_MIME_TYPES,
  DRIVER_DOCUMENT_TYPES,
  DRIVER_STATUSES,
} from '../constants/index.js';

export const driverSchema = z.object({
  fullName: z.string().min(3, 'Numele complet este obligatoriu.'),
  phone: z.string().min(10, 'Telefonul este obligatoriu.'),
  cnp: z.string().length(13).optional(),
  address: z.string().optional(),
  licenseNumber: z.string().min(5, 'Numărul permisului este obligatoriu.'),
  licenseCategory: z.string().min(1, 'Categoria permisului este obligatorie.'),
  licenseExpiry: z.string().min(1, 'Data expirării permisului este obligatorie.'),
  status: z.enum(DRIVER_STATUSES).default('DISPONIBIL'),
  currentVehicleId: z.string().uuid().optional(),
  hiredAt: z.string().optional(),
});

export const driverCreateSchema = driverSchema;

export const driverAvatarCreateSchema = z.object({
  fileName: z.string().min(1, 'Fișierul avatar este obligatoriu.'),
  mimeType: z.enum(DRIVER_AVATAR_MIME_TYPES).optional(),
  sizeBytes: z.number().int().positive().optional(),
});

export const driverDocumentCreateSchema = z.object({
  documentType: z.enum(DRIVER_DOCUMENT_TYPES),
  fileName: z.string().min(1, 'Fișierul documentului este obligatoriu.'),
  mimeType: z.enum(DRIVER_DOCUMENT_MIME_TYPES).optional(),
  sizeBytes: z.number().int().positive().optional(),
  issuedAt: z.string().optional(),
  expiresAt: z.string().optional(),
  notes: z.string().optional(),
});

export const driverOnboardingCreateSchema = z.object({
  firstName: z.string().min(2, 'Prenumele este obligatoriu.'),
  lastName: z.string().min(2, 'Numele este obligatoriu.'),
  email: z.string().email('Adresa de email nu este validă.'),
  phone: z.string().min(10, 'Telefonul este obligatoriu.'),
  cnp: z.string().length(13, 'CNP-ul trebuie să aibă exact 13 cifre.'),
  address: z.string().min(5, 'Adresa este obligatorie.'),
  licenseNumber: z.string().min(5, 'Numărul permisului este obligatoriu.'),
  licenseCategory: z.string().min(1, 'Categoria permisului este obligatorie.'),
  licenseExpiry: z.string().min(1, 'Data expirării permisului este obligatorie.'),
  hiredAt: z.string().optional(),
});

export const driverAssignVehicleSchema = z.object({
  vehicleId: z.string().uuid(),
});

export const driverOnboardingReviewSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    rejectionReason: z.string().max(500).optional(),
  })
  .superRefine((payload, context) => {
    if (payload.decision === 'REJECT' && !payload.rejectionReason?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'Motivul respingerii este obligatoriu.',
      });
    }
  });

export const driverDocumentReviewSchema = z.object({
  status: z.enum(DOCUMENT_STATUSES),
  rejectionNote: z.string().max(500).optional(),
});

export type DriverSchema = z.infer<typeof driverSchema>;
export type DriverCreateInput = z.infer<typeof driverCreateSchema>;
export type DriverAvatarCreateInput = z.infer<typeof driverAvatarCreateSchema>;
export type DriverDocumentCreateInput = z.infer<typeof driverDocumentCreateSchema>;
export type DriverOnboardingCreateInput = z.infer<typeof driverOnboardingCreateSchema>;
export type DriverAssignVehicleInput = z.infer<typeof driverAssignVehicleSchema>;
export type DriverOnboardingReviewInput = z.infer<typeof driverOnboardingReviewSchema>;
export type DriverDocumentReviewInput = z.infer<typeof driverDocumentReviewSchema>;

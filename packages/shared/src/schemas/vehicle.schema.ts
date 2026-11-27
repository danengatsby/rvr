import { z } from 'zod';
import {
  VEHICLE_CATEGORIES,
  VEHICLE_DOCUMENT_MIME_TYPES,
  VEHICLE_DOCUMENT_TYPES,
  VEHICLE_STATUSES,
} from '../constants/index.js';
import { isValidVin } from '../utils/validate-vin.js';

export const vehicleSchema = z.object({
  plateNumber: z.string().min(5, 'Numărul de înmatriculare este obligatoriu.').max(10),
  brand: z.string().min(2, 'Marca este obligatorie.').max(100),
  model: z.string().min(1, 'Modelul este obligatoriu.').max(100),
  year: z.coerce.number().int().min(2005).max(2035),
  vin: z
    .string()
    .length(17, 'VIN-ul trebuie să aibă exact 17 caractere.')
    .refine(isValidVin, 'VIN-ul nu respectă formatul valid.'),
  color: z.string().optional(),
  category: z.enum(VEHICLE_CATEGORIES),
  seats: z.coerce.number().int().min(2).max(8).default(4),
  kmTotal: z.coerce.number().int().min(0).default(0),
  itpExpiry: z.string().min(1, 'Data ITP este obligatorie.'),
  rcaExpiry: z.string().min(1, 'Data RCA este obligatorie.'),
  revizieExpiry: z.string().optional(),
  rovinietaExpiry: z.string().optional(),
  status: z.enum(VEHICLE_STATUSES).default('ACTIV'),
});

export const vehicleCreateSchema = vehicleSchema;

export const vehicleDocumentCreateSchema = z.object({
  documentType: z.enum(VEHICLE_DOCUMENT_TYPES),
  fileName: z.string().min(1, 'Numele fișierului este obligatoriu.').max(255),
  mimeType: z.enum(VEHICLE_DOCUMENT_MIME_TYPES).optional(),
  sizeBytes: z.coerce.number().int().min(0).optional(),
  issuedAt: z.string().optional(),
  expiresAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export type VehicleSchema = z.infer<typeof vehicleSchema>;
export type VehicleCreateInput = z.infer<typeof vehicleCreateSchema>;
export type VehicleDocumentCreateInput = z.infer<typeof vehicleDocumentCreateSchema>;

import type { VEHICLE_CATEGORIES, VEHICLE_DOCUMENT_TYPES, VEHICLE_STATUSES } from '../constants/index.js';

export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];
export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];
export type VehicleDocumentType = (typeof VEHICLE_DOCUMENT_TYPES)[number];

export type VehicleDocument = {
  id: string;
  type: VehicleDocumentType;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  issuedAt?: string;
  expiresAt?: string;
  notes?: string;
  storageKey?: string;
  downloadUrl?: string;
  uploadedAt: string;
};

export type Vehicle = {
  id: string;
  plateNumber: string;
  brand: string;
  model: string;
  year: number;
  vin: string;
  color?: string;
  category: VehicleCategory;
  seats: number;
  kmTotal: number;
  itpExpiry: string;
  rcaExpiry: string;
  revizieExpiry?: string;
  rovinietaExpiry?: string;
  status: VehicleStatus;
  photos?: string[];
  documents?: VehicleDocument[];
  assignedDriverId?: string;
  assignedDriverName?: string;
  createdAt?: string;
  updatedAt?: string;
};

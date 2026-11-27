import type {
  DOCUMENT_STATUSES,
  DRIVER_DOCUMENT_TYPES,
  DRIVER_ONBOARDING_STATUSES,
  DRIVER_STATUSES,
} from '../constants/index.js';

export type DriverStatus = (typeof DRIVER_STATUSES)[number];
export type DriverDocumentType = (typeof DRIVER_DOCUMENT_TYPES)[number];
export type DriverOnboardingStatus = (typeof DRIVER_ONBOARDING_STATUSES)[number];
export type DriverDocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export type DriverAvatar = {
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  storageKey?: string;
  downloadUrl?: string;
  uploadedAt: string;
};

export type DriverDocument = {
  id: string;
  type: DriverDocumentType;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  status?: DriverDocumentStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionNote?: string;
  issuedAt?: string;
  expiresAt?: string;
  notes?: string;
  storageKey?: string;
  downloadUrl?: string;
  previewUrl?: string;
  uploadedAt: string;
};

export type Driver = {
  id: string;
  userId?: string;
  email?: string;
  isActive?: boolean;
  firstName?: string;
  lastName?: string;
  fullName: string;
  phone: string;
  cnp: string;
  address: string;
  licenseNumber: string;
  licenseCategory: string;
  licenseExpiry: string;
  ratingAvg: number;
  totalRides: number;
  totalKm: number;
  status: DriverStatus;
  currentVehicleId?: string;
  currentVehiclePlate?: string;
  hiredAt: string;
  currentLat?: number;
  currentLng?: number;
  lastSeenAt?: string;
  revenueToday?: number;
  hoursWorked?: number;
  avatar?: DriverAvatar;
  documents?: DriverDocument[];
  onboardingStatus?: DriverOnboardingStatus;
  onboardingStep?: number;
  rejectionReason?: string;
  activatedAt?: string;
  activatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
};

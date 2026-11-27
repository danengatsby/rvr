export const USER_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'DISPATCHER', 'FLEET_MANAGER', 'READ_ONLY', 'DRIVER'] as const;
export const PLAN_TYPES = ['BASIC', 'PRO', 'ENTERPRISE'] as const;
export const ADMIN_COMPATIBLE_ROLES = ['ADMIN', 'ORG_ADMIN'] as const;
export const ADMIN_REVIEW_ROLES = ['SUPER_ADMIN', ...ADMIN_COMPATIBLE_ROLES] as const;
export const DISPATCH_ACCESS_ROLES = ['SUPER_ADMIN', ...ADMIN_COMPATIBLE_ROLES, 'DISPATCHER'] as const;
export const FLEET_ACCESS_ROLES = ['SUPER_ADMIN', ...ADMIN_COMPATIBLE_ROLES, 'FLEET_MANAGER'] as const;
export const REPORT_VIEWER_ROLES = [
  'SUPER_ADMIN',
  ...ADMIN_COMPATIBLE_ROLES,
  'DISPATCHER',
  'FLEET_MANAGER',
  'READ_ONLY',
] as const;
export const APP_CONFIG_KEYS = [
  'BRANDING',
  'FEATURE_FLAGS',
  'MAP_CENTER',
  'MAP_DEFAULT_ZOOM',
  'MAP_BOUNDS',
  'MAP_LABEL',
  'DISPATCH_SETTINGS',
] as const;
export const DISCOUNT_TYPES = ['PERCENTAGE', 'FIXED_AMOUNT'] as const;
export const PRICING_RULE_TYPES = [
  'PEAK_HOURS',
  'NIGHT_SURCHARGE',
  'ZONE_PREMIUM',
  'SPECIAL_EVENT',
  'FLAT_RATE',
] as const;
export const DRIVER_STATUSES = [
  'DISPONIBIL',
  'PENDING_RESPONSE',
  'DRIVER_ON_WAY',
  'IN_CURSA',
  'OFFLINE',
  'SUSPENDAT',
] as const;
export const DRIVER_ONBOARDING_STATUSES = [
  'PENDING_PERSONAL_DATA',
  'PENDING_DOCUMENTS',
  'PENDING_VEHICLE',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
] as const;
export const DRIVER_DOCUMENT_TYPES = [
  'PERMIS_FATA',
  'PERMIS_VERSO',
  'BULETIN',
  'CAZIER',
  'CONTRACT',
  'ATESTAT',
  'FISA_MEDICALA',
  'ALTELE',
  'IDENTITY_CARD',
  'DRIVER_LICENSE',
  'TAXI_AUTHORIZATION',
  'MEDICAL_CERTIFICATE',
  'CRIMINAL_RECORD',
] as const;
export const DRIVER_ONBOARDING_DOCUMENT_TYPES = [
  'IDENTITY_CARD',
  'DRIVER_LICENSE',
  'TAXI_AUTHORIZATION',
  'MEDICAL_CERTIFICATE',
  'CRIMINAL_RECORD',
  'CONTRACT',
] as const;
export const DRIVER_REQUIRED_ONBOARDING_DOCUMENT_TYPES = [
  'IDENTITY_CARD',
  'DRIVER_LICENSE',
  'TAXI_AUTHORIZATION',
  'MEDICAL_CERTIFICATE',
] as const;
export const DRIVER_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const DRIVER_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const DOCUMENT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const;
export const VEHICLE_STATUSES = ['ACTIV', 'IN_REVIZIE', 'AVARIAT', 'RETRAS'] as const;
export const VEHICLE_DOCUMENT_TYPES = ['CARTE', 'TALON', 'ITP', 'RCA', 'REVIZIE', 'FOTOGRAFII', 'ALTELE'] as const;
export const VEHICLE_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const VEHICLE_CATEGORIES = ['SEDAN', 'SUV', 'VAN', 'PREMIUM', 'ELECTRIC'] as const;
export const RIDE_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'DRIVER_ON_WAY',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export const RIDE_CANCEL_REASONS = [
  'CLIENT_REQUEST',
  'DRIVER_UNAVAILABLE',
  'NO_DRIVERS_AVAILABLE',
  'DUPLICATE',
  'DISPATCHER_DECISION',
  'TECHNICAL_ISSUE',
] as const;
export const RIDE_CANCEL_REASON_LABELS = {
  CLIENT_REQUEST: 'Solicitare client',
  DRIVER_UNAVAILABLE: 'Șofer indisponibil',
  NO_DRIVERS_AVAILABLE: 'Niciun șofer disponibil',
  DUPLICATE: 'Cursă duplicat',
  DISPATCHER_DECISION: 'Decizie dispecer',
  TECHNICAL_ISSUE: 'Problemă tehnică',
} as const;
export const RIDE_RATING_SCORES = [1, 2, 3, 4, 5] as const;
export const PAYMENT_METHODS = ['CASH', 'CARD', 'VOUCHER', 'CORPORATE_ACCOUNT'] as const;
export const PAYMENT_STATUSES = ['PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'] as const;
export const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED'] as const;
export const SHIFT_STATUSES = ['SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export const REPORT_EXPORT_FORMATS = ['PDF'] as const;
export const LIVE_MARKER_STATUSES = ['online', 'warning', 'danger'] as const;

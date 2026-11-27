import type { AuthenticatedUser, UserRole } from './auth.types.js';
import type { ClientRecord, CorporateAccountRecord, InvoiceRecord } from './client.types.js';
import type { Driver, DriverStatus } from './driver.types.js';
import type { Ride, PaymentMethod, RideStatus } from './ride.types.js';
import type { AuditLogEntry } from './audit.types.js';
import type {
  DashboardSummary,
  DriverPerformanceReport,
  FleetUtilizationReport,
  LiveVehicleStatus,
  MapMarker,
  ReportsOverview,
  RevenueByZoneReport,
  RevenueSeriesPoint,
} from './reports.types.js';
import type { Shift, ShiftStatus, ShiftTemplate } from './shift.types.js';
import type { Vehicle, VehicleCategory, VehicleStatus } from './vehicle.types.js';
import type { DISCOUNT_TYPES, PAYMENT_STATUSES, PRICING_RULE_TYPES } from '../constants/index.js';

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type DiscountType = (typeof DISCOUNT_TYPES)[number];
export type PricingRuleType = (typeof PRICING_RULE_TYPES)[number];

export type UserRecord = AuthenticatedUser & {
  passwordHash: string;
  isActive: boolean;
  lastLoginAt?: string;
};

export type VehicleRecord = Vehicle;
export type DriverRecord = Driver;
export type RideRecord = Ride;
export type ClientStoreRecord = ClientRecord;
export type CorporateAccountStoreRecord = CorporateAccountRecord;
export type InvoiceStoreRecord = InvoiceRecord;
export type ShiftTemplateRecord = ShiftTemplate;
export type ShiftRecord = Shift;
export type AuditLogRecord = AuditLogEntry;

export type PaymentRecord = {
  id: string;
  rideId: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  stripePaymentId?: string;
  stripePaymentIntentId?: string;
  stripeClientSecret?: string;
  stripePaymentMethodId?: string;
  stripeStatus?: string;
  invoiceNumber?: string;
  receiptUrl?: string;
  receiptSentAt?: string;
  failureReason?: string;
  paidAt?: string;
  refundedAt?: string;
  refundReason?: string;
  stripeRefundId?: string;
  createdAt: string;
};

export type TariffZoneRecord = {
  id: string;
  name: string;
  description: string;
  polygon: Array<{ lat: number; lng: number }>;
  baseFare: number;
  pricePerKm: number;
  pricePerMin: number;
  nightMultiplier: number;
  weekendMultiplier: number;
  priority: number;
  isDefault: boolean;
  isActive: boolean;
};

export type PricingRuleRecord = {
  id: string;
  name: string;
  type: PricingRuleType;
  multiplier: number;
  flatRate?: number;
  conditions: Record<string, unknown>;
  priority: number;
  isActive: boolean;
};

export type PromoCodeRecord = {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minRideValue?: number;
  maxUses?: number;
  usedCount: number;
  validFrom: string;
  validUntil?: string;
  isActive: boolean;
};

export type DriverLocationRecord = {
  id: string;
  driverId: string;
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
  accuracyM: number;
  recordedAt: string;
};

export type NotificationRecord = {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
};

export type ShiftTemplateStoreRecord = {
  id: string;
  name: string;
  startHour: number;
  endHour: number;
  daysOfWeek: number[];
  minDrivers: number;
  createdAt: string;
  updatedAt: string;
};

export type ShiftStoreRecord = {
  id: string;
  driverId: string;
  vehicleId?: string;
  templateId?: string;
  startTime: string;
  endTime: string;
  actualStart?: string;
  actualEnd?: string;
  status: ShiftStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

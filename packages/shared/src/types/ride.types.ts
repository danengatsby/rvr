import type { PAYMENT_METHODS, RIDE_CANCEL_REASONS, RIDE_RATING_SCORES, RIDE_STATUSES } from '../constants/index.js';

export type RideStatus = (typeof RIDE_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type RideCancelReason = (typeof RIDE_CANCEL_REASONS)[number];
export type RideRatingScore = (typeof RIDE_RATING_SCORES)[number];
export type RideHistoryEntryType = 'CREATED' | 'ASSIGNED' | 'REASSIGNED' | 'STARTED' | 'COMPLETED' | 'CANCELLED';

export type Ride = {
  id: string;
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
  driverId?: string;
  driverName?: string;
  vehicleId?: string;
  vehiclePlate?: string;
  dispatcherId?: string;
  corporateAccountId?: string;
  invoiceId?: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  distanceKm: number;
  durationMin: number;
  price: number;
  priceBeforeDiscount?: number;
  promoDiscount?: number;
  status: RideStatus;
  tariffZoneId?: string;
  zone?: string;
  zoneName?: string;
  promoCode?: string;
  appliedPricingRules?: string[];
  paymentMethod?: PaymentMethod;
  cancelReason?: RideCancelReason;
  notes?: string;
  createdAt: string;
  assignedAt?: string;
  /** When the driver reported arriving at the pickup point. */
  arrivedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  ratingScore?: RideRatingScore;
  ratingComment?: string;
  ratedAt?: string;
};

export type RideAssignmentSource =
  | 'CREATE_RIDE'
  | 'MANUAL_ASSIGN'
  | 'MANUAL_REASSIGN'
  | 'AUTO_PENDING_QUEUE'
  | 'AUTO_REASSIGN_AFTER_DRIVER_DECLINE';

export type RideAssignmentScoreBreakdown = {
  distanceKm: number;
  etaMin: number;
  proximity: number;
  eta: number;
  activeShift: number;
  freshness: number;
  rating: number;
  experience: number;
  profitability: number;
  corporatePriority: number;
  total: number;
  hasActiveShift: boolean;
};

export type RideAssignmentRequestedPayload = {
  rideId: string;
  driverId: string;
  vehicleId?: string;
  source: RideAssignmentSource;
  previousDriverId?: string;
  previousVehicleId?: string;
  requestedByUserId?: string;
  reason?: string;
  score?: RideAssignmentScoreBreakdown;
};

export type RideReassignedPayload = {
  rideId: string;
  previousDriverId: string;
  newDriverId: string;
  previousVehicleId?: string;
  newVehicleId?: string;
  source: RideAssignmentSource;
  requestedByUserId?: string;
  reason?: string;
  score?: RideAssignmentScoreBreakdown;
};

export type RideHistoryEntry = {
  id: string;
  rideId: string;
  type: RideHistoryEntryType;
  title: string;
  description?: string;
  status?: RideStatus;
  reason?: RideCancelReason;
  actorId?: string;
  actorEmail?: string;
  createdAt: string;
  metadata?: Record<string, string | number | boolean | null>;
};

export type RideRating = {
  id: string;
  rideId: string;
  driverId: string;
  score: RideRatingScore;
  comment?: string;
  ratedBy?: string;
  createdAt: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  rideStatus?: RideStatus;
};

export type DriverRatingDistributionEntry = {
  score: RideRatingScore;
  count: number;
};

export type DriverRatingTrendEntry = {
  month: string;
  averageScore: number;
  totalRatings: number;
};

export type DriverRatingSummary = {
  driverId: string;
  averageScore: number;
  totalRatings: number;
  distribution: DriverRatingDistributionEntry[];
  monthlyTrend: DriverRatingTrendEntry[];
  latestRatings: RideRating[];
};

export type RideTrackingLink = {
  rideId: string;
  token: string;
  url: string;
  expiresAt: string;
};

export type PublicTrackingDriver = {
  id: string;
  fullName: string;
  phone?: string;
  vehiclePlate?: string;
};

export type PublicTrackingLocation = {
  lat: number;
  lng: number;
  heading?: number;
  recordedAt?: string;
};

export type PublicRideTrackingState = {
  token: string;
  expiresAt: string;
  ride: Ride;
  driver?: PublicTrackingDriver;
  lastLocation?: PublicTrackingLocation;
};

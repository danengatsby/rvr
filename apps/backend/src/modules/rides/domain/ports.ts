import type { DomainValidationError } from '@/modules/rides/domain/errors/domain.error';
import type { RideDomainEvent } from '@/modules/rides/domain/events/ride.domain-event';
import type { DriverRecord, RideCancelReason, RideRecord, RideStatus, TariffZoneRecord } from '@/types/models.types';
import type { Result } from '@/modules/rides/domain/result';

export type LatLng = {
  lat: number;
  lng: number;
};

export type RouteEstimate = {
  distanceKm: number;
  durationMin: number;
  etaMin: number;
};

export type RideCreatePersistencePayload = {
  id?: string;
  clientId?: string;
  driverId?: string;
  vehicleId?: string;
  dispatcherId?: string;
  corporateAccountId?: string;
  invoiceId?: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  durationMin: number;
  price: number;
  priceBeforeDiscount?: number;
  promoDiscount?: number;
  promoCodeId?: string;
  paymentMethod?: 'CASH' | 'CARD' | 'VOUCHER' | 'CORPORATE_ACCOUNT';
  pricingRuleSnapshot?: Array<{
    id: string;
    name: string;
    type: string;
    multiplier: number;
    flatRate?: number;
  }>;
  tariffZoneId?: string;
  status: RideStatus;
  notes?: string;
  assignedAt?: string;
};

export type RideUpdatePersistencePayload = Partial<{
  clientId?: string | null;
  driverId?: string | null;
  vehicleId?: string | null;
  corporateAccountId?: string | null;
  invoiceId?: string | null;
  paymentMethod?: 'CASH' | 'CARD' | 'VOUCHER' | 'CORPORATE_ACCOUNT';
  status: RideStatus;
  notes?: string;
  cancelReason?: RideCancelReason | null;
  assignedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}>;

export type RideListFilters = {
  status?: RideStatus;
  search?: string;
};

export type ActiveRideFilters = RideListFilters & {
  driverId?: string;
  zone?: string;
};

export interface RideRepositoryPort {
  findMany(page?: number, pageSize?: number, filters?: RideListFilters): Promise<{
    items: RideRecord[];
    total: number;
    page: number;
    pageSize: number;
  }>;
  findById(id: string): Promise<RideRecord | null>;
  findActive(filters?: ActiveRideFilters): Promise<RideRecord[]>;
  countAll(): Promise<number>;
  countByStatuses(statuses: RideStatus[]): Promise<number>;
  getCompletedAveragePrice(): Promise<number>;
}

export interface RideWriteTransactionPort {
  createRide(payload: RideCreatePersistencePayload, events?: RideDomainEvent[]): Promise<RideRecord>;
  updateRide(id: string, payload: RideUpdatePersistencePayload, events?: RideDomainEvent[]): Promise<RideRecord>;
}

export interface DriverRepositoryPort {
  findAvailableForAllocation(): Promise<DriverRecord[]>;
  findActiveShiftDriverIds(driverIds: string[]): Promise<string[]>;
  findById(id: string): Promise<DriverRecord | null>;
  findAvailableDriver?(id: string): Promise<DriverRecord | null>;
}

export interface TariffZoneRepositoryPort {
  findById(id?: string): Promise<TariffZoneRecord | null>;
  findByName(name: string): Promise<TariffZoneRecord | null>;
  findDefault(): Promise<TariffZoneRecord | null>;
  findContainingCoordinates(coordinates: LatLng): Promise<TariffZoneRecord | null>;
}

export type RidePricingQuote = {
  amount: number;
  priceBeforeDiscount: number;
  promoDiscount: number;
  promoCodeId?: string;
  pricingRuleSnapshot: Array<{
    id: string;
    name: string;
    type: string;
    multiplier: number;
    flatRate?: number;
  }>;
};

export interface PricingQuotePort {
  quote(input: {
    zone: TariffZoneRecord | null;
    distanceKm: number;
    durationMin: number;
    rideDate?: Date;
    promoCode?: string;
  }): Promise<Result<RidePricingQuote, DomainValidationError>>;
  markPromoCodeUsed(promoCodeId?: string): Promise<void>;
}

export interface MapServicePort {
  geocodeAddress(address: string): Promise<LatLng>;
  estimateRoute(origin: LatLng, destination: LatLng): Promise<RouteEstimate>;
}

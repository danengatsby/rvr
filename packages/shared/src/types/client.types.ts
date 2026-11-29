import type { INVOICE_STATUSES, PAYMENT_METHODS } from '../constants/index.js';
import type { Ride } from './ride.types.js';

export type ClientAuthUser = {
  id: string;
  phone: string;
  name?: string;
  email?: string;
  organizationId: string;
};

export type ClientAuthSession = {
  accessToken: string;
  client: ClientAuthUser;
};

export type ClientRecord = {
  id: string;
  phone: string;
  name?: string;
  email?: string;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
};

export type ClientSavedAddressRecord = {
  id: string;
  label: string;
  address: string;
  lat?: number;
  lng?: number;
  lastUsedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type ClientRideRecord = Ride & {
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
  corporateAccountId?: string;
  invoiceId?: string;
};

export type CorporateAccountRecord = {
  id: string;
  name: string;
  vatNumber: string;
  address: string;
  email: string;
  invoiceEmail: string;
  paymentTerms: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type InvoicePaymentMethod = (typeof PAYMENT_METHODS)[number];

export type InvoiceRecord = {
  id: string;
  invoiceNumber: string;
  clientId?: string;
  corporateAccountId?: string;
  subtotal: number;
  vatAmount: number;
  total: number;
  currency: string;
  status: InvoiceStatus;
  issuedAt?: string;
  dueAt?: string;
  paidAt?: string;
  pdfUrl?: string;
  smartbillId?: string;
  rides: Array<Pick<ClientRideRecord, 'id' | 'pickupAddress' | 'dropoffAddress' | 'price' | 'completedAt'>>;
  createdAt: string;
  updatedAt: string;
};

/** Runtime settings the client app reads at start-up instead of baking them into the build. */
export type ClientAppConfig = {
  /** Card payments are offered only when Stripe is configured. */
  cardPaymentsEnabled: boolean;
  /** When true, a card ride needs the fare held on the card before it is ordered. */
  cardPreauthEnabled: boolean;
  stripePublishableKey?: string;
  pushEnabled: boolean;
  pushPublicKey?: string;
};

/** What the dispatcher sees after typing a caller's phone number. */
export type DispatchClientLookup = {
  phone: string;
  client: Pick<ClientRecord, 'id' | 'phone' | 'name'> | null;
  /** Distinct addresses from the client's latest rides and saved addresses, most recent first. */
  recentPlaces: Array<{
    label?: string;
    address: string;
    lat?: number;
    lng?: number;
  }>;
};

export type ClientCardPreauthorization = {
  paymentIntentId: string;
  clientSecret: string;
  /** Amount held on the card, in RON. */
  amount: number;
};

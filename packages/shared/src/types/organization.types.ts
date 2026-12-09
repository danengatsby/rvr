import type { PLAN_TYPES } from '../constants/index.js';

export type PlanType = (typeof PLAN_TYPES)[number];

export type TenantBrandingSettings = {
  displayName: string;
  mark?: string;
  primaryColor?: string;
  accentColor?: string;
  supportEmail?: string;
  publicHost?: string;
};

export type TenantFeatureFlags = {
  multiTenant: boolean;
  clientApp: boolean;
  smartbill: boolean;
  corporateBilling: boolean;
  reports: boolean;
  promoCodes: boolean;
  selfServiceSignup: boolean;
};

export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type SubscriptionProvider = 'MANUAL' | 'STRIPE';
export type StripeProrationBehavior = 'always_invoice' | 'create_prorations' | 'none';

export type OrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  plan: PlanType;
  isActive: boolean;
  suspendedAt?: string;
  deletedAt?: string;
  billingEmail?: string;
  settings?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type OrganizationStats = {
  organizationId: string;
  totalUsers: number;
  totalDrivers: number;
  activeDrivers: number;
  totalVehicles: number;
  activeVehicles: number;
  totalRides: number;
  completedRides: number;
  revenueTotal: number;
  revenueLast30Days: number;
  pendingReviewDrivers: number;
  pendingPayments: number;
};

export type TenantSubscriptionSummary = {
  status: SubscriptionStatus;
  provider: SubscriptionProvider;
  managedByStripe: boolean;
  billingCycle: BillingCycle;
  seatCount: number;
  monthlyBasePrice: number;
  monthlySeatPrice: number;
  estimatedMonthlyTotal: number;
  estimatedAnnualRunRate: number;
  renewsAt?: string;
  trialEndsAt?: string;
  autoRenew: boolean;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeCurrentPeriodEnd?: string;
};

export type CurrentTenantSettings = {
  organization: OrganizationSummary;
  branding: TenantBrandingSettings;
  featureFlags: TenantFeatureFlags;
  subscription: TenantSubscriptionSummary;
};

export type SuperAdminCommercialProfile = {
  organization: OrganizationSummary;
  branding: TenantBrandingSettings;
  featureFlags: TenantFeatureFlags;
  subscription: TenantSubscriptionSummary;
};

export type TenantRegistrationInput = {
  organizationName: string;
  organizationSlug: string;
  adminEmail: string;
  password: string;
  plan: PlanType;
  billingEmail?: string;
};

export type SuperAdminBillingEntry = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  completedPayments: number;
  revenueTotal: number;
  revenueLast30Days: number;
  refundedPayments: number;
};

export type SuperAdminCommercialOrganization = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  plan: PlanType;
  isActive: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionProvider: SubscriptionProvider;
  managedByStripe: boolean;
  billingCycle: BillingCycle;
  seatCount: number;
  monthlyRecurringRevenue: number;
  revenueLast30Days: number;
  lifetimeRevenue: number;
  featureFlagsEnabled: number;
};

export type SuperAdminCommercialOverview = {
  summary: {
    organizationCount: number;
    activeOrganizationCount: number;
    trialOrganizations: number;
    paidOrganizations: number;
    monthlyRecurringRevenue: number;
    annualRunRate: number;
  };
  planDistribution: Array<{
    plan: PlanType;
    organizations: number;
    monthlyRecurringRevenue: number;
  }>;
  organizations: SuperAdminCommercialOrganization[];
};

export type SuperAdminCommercialUpdateInput = {
  plan: PlanType;
  isActive: boolean;
  billingEmail?: string;
  stripeProrationBehavior?: StripeProrationBehavior;
  branding: TenantBrandingSettings;
  featureFlags: TenantFeatureFlags;
  subscription: {
    status: SubscriptionStatus;
    billingCycle: BillingCycle;
    seatCount: number;
    autoRenew: boolean;
    renewsAt?: string;
    trialEndsAt?: string;
  };
};

export type SuperAdminStripeBillingSession = {
  url: string;
  sessionId?: string;
};

export type SuperAdminSubscriptionSyncInput = {
  checkoutSessionId?: string;
  subscriptionId?: string;
};

export type SuperAdminSubscriptionPreviewInput = {
  plan: PlanType;
  billingCycle: BillingCycle;
  seatCount: number;
  autoRenew: boolean;
  stripeProrationBehavior?: StripeProrationBehavior;
};

export type SuperAdminStripeCatalogCoverage = {
  plan: PlanType;
  billingCycle: BillingCycle;
  supported: boolean;
};

export type SuperAdminSubscriptionPreview = {
  currentPlan: PlanType;
  nextPlan: PlanType;
  currentBillingCycle: BillingCycle;
  nextBillingCycle: BillingCycle;
  currentSeatCount: number;
  nextSeatCount: number;
  currentMonthlyRecurringRevenue: number;
  nextMonthlyRecurringRevenue: number;
  monthlyRecurringRevenueDelta: number;
  annualRunRateDelta: number;
  prorationBehavior: StripeProrationBehavior;
  prorationLabel: string;
  executionPath: 'MANUAL' | 'STRIPE_UPDATE' | 'STRIPE_CHECKOUT';
  desiredCatalogSupported: boolean;
  requiresCatalogForManagedUpdate: boolean;
  canApplyManagedUpdate: boolean;
  checkoutUsesCatalog: boolean;
  catalogCoverage: SuperAdminStripeCatalogCoverage[];
};

export type SuperAdminSystemHealth = {
  status: string;
  databaseLatencyMs?: number;
  redisLatencyMs?: number;
  organizationCount: number;
  activeOrganizationCount: number;
  totalUsers: number;
  totalDrivers: number;
  totalRides: number;
};

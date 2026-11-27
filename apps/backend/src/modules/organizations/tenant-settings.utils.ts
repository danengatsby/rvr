import type {
  BillingCycle,
  PlanType,
  SubscriptionProvider,
  SubscriptionStatus,
  TenantBrandingSettings,
  TenantFeatureFlags,
  TenantSubscriptionSummary,
} from '@taxi/shared';

type JsonRecord = Record<string, unknown>;

const PLAN_PRICING: Record<PlanType, { monthlyBasePrice: number; monthlySeatPrice: number }> = {
  BASIC: {
    monthlyBasePrice: 149,
    monthlySeatPrice: 19,
  },
  PRO: {
    monthlyBasePrice: 349,
    monthlySeatPrice: 29,
  },
  ENTERPRISE: {
    monthlyBasePrice: 899,
    monthlySeatPrice: 49,
  },
};

const isRecord = (value: unknown): value is JsonRecord => typeof value === 'object' && value !== null;

const toString = (value: unknown) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined);

const toBoolean = (value: unknown) => (typeof value === 'boolean' ? value : undefined);

const toPositiveInteger = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;

const toIsoDate = (value: unknown) => {
  const parsedValue = toString(value);

  if (!parsedValue) {
    return undefined;
  }

  const parsedDate = new Date(parsedValue);

  return Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate.toISOString();
};

const toBillingCycle = (value: unknown): BillingCycle | undefined =>
  value === 'MONTHLY' || value === 'ANNUAL' ? value : undefined;

const toSubscriptionProvider = (value: unknown): SubscriptionProvider | undefined =>
  value === 'MANUAL' || value === 'STRIPE' ? value : undefined;

const toSubscriptionStatus = (value: unknown): SubscriptionStatus | undefined =>
  value === 'TRIAL' || value === 'ACTIVE' || value === 'PAST_DUE' || value === 'CANCELLED' ? value : undefined;

const calculateTotals = (monthlyBasePrice: number, monthlySeatPrice: number, seatCount: number) => {
  const estimatedMonthlyTotal = monthlyBasePrice + monthlySeatPrice * Math.max(seatCount, 0);

  return {
    estimatedMonthlyTotal,
    estimatedAnnualRunRate: estimatedMonthlyTotal * 12,
  };
};

export const defaultTenantBranding = (organizationName: string, slug: string): TenantBrandingSettings => ({
  displayName: organizationName,
  mark: organizationName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((chunk) => chunk.slice(0, 1).toUpperCase())
    .join('') || 'TX',
  primaryColor: '#0f766e',
  accentColor: '#f59e0b',
  supportEmail: `support@${slug}.taxi-app.local`,
  publicHost: `${slug}.taxi-app.local`,
});

export const defaultTenantFeatureFlags = (plan: PlanType): TenantFeatureFlags => ({
  multiTenant: true,
  clientApp: plan !== 'BASIC',
  smartbill: plan === 'ENTERPRISE',
  corporateBilling: plan !== 'BASIC',
  reports: plan !== 'BASIC',
  promoCodes: plan !== 'BASIC',
  selfServiceSignup: true,
});

export const defaultTenantSubscription = (
  plan: PlanType,
  seatCount = 1,
  now = new Date()
): TenantSubscriptionSummary => {
  const pricing = PLAN_PRICING[plan];
  const renewsAt = new Date(now);
  renewsAt.setDate(renewsAt.getDate() + 14);
  const totals = calculateTotals(pricing.monthlyBasePrice, pricing.monthlySeatPrice, seatCount);

  return {
    status: 'TRIAL',
    provider: 'MANUAL',
    managedByStripe: false,
    billingCycle: 'MONTHLY',
    seatCount,
    monthlyBasePrice: pricing.monthlyBasePrice,
    monthlySeatPrice: pricing.monthlySeatPrice,
    estimatedMonthlyTotal: totals.estimatedMonthlyTotal,
    estimatedAnnualRunRate: totals.estimatedAnnualRunRate,
    trialEndsAt: renewsAt.toISOString(),
    renewsAt: renewsAt.toISOString(),
    autoRenew: true,
  };
};

export const readOrganizationSettings = (value: unknown): JsonRecord => (isRecord(value) ? value : {});

export const resolveTenantBranding = (
  value: unknown,
  organizationName: string,
  slug: string
): TenantBrandingSettings => {
  const defaults = defaultTenantBranding(organizationName, slug);
  const record = isRecord(value) ? value : {};

  return {
    displayName: toString(record.displayName) ?? defaults.displayName,
    mark: toString(record.mark) ?? defaults.mark,
    primaryColor: toString(record.primaryColor) ?? defaults.primaryColor,
    accentColor: toString(record.accentColor) ?? defaults.accentColor,
    supportEmail: toString(record.supportEmail) ?? defaults.supportEmail,
    publicHost: toString(record.publicHost) ?? defaults.publicHost,
  };
};

export const resolveTenantFeatureFlags = (value: unknown, plan: PlanType): TenantFeatureFlags => {
  const defaults = defaultTenantFeatureFlags(plan);
  const record = isRecord(value) ? value : {};

  return {
    multiTenant: toBoolean(record.multiTenant) ?? defaults.multiTenant,
    clientApp: toBoolean(record.clientApp) ?? defaults.clientApp,
    smartbill: toBoolean(record.smartbill) ?? defaults.smartbill,
    corporateBilling: toBoolean(record.corporateBilling) ?? defaults.corporateBilling,
    reports: toBoolean(record.reports) ?? defaults.reports,
    promoCodes: toBoolean(record.promoCodes) ?? defaults.promoCodes,
    selfServiceSignup: toBoolean(record.selfServiceSignup) ?? defaults.selfServiceSignup,
  };
};

export const resolveTenantSubscription = (
  value: unknown,
  plan: PlanType,
  seatCount: number
): TenantSubscriptionSummary => {
  const defaults = defaultTenantSubscription(plan, seatCount);
  const record = isRecord(value) ? value : {};
  const monthlyBasePrice = typeof record.monthlyBasePrice === 'number' ? record.monthlyBasePrice : defaults.monthlyBasePrice;
  const monthlySeatPrice = typeof record.monthlySeatPrice === 'number' ? record.monthlySeatPrice : defaults.monthlySeatPrice;
  const resolvedSeatCount = Math.max(toPositiveInteger(record.seatCount) ?? defaults.seatCount, seatCount);
  const stripeCustomerId = toString(record.stripeCustomerId);
  const stripeSubscriptionId = toString(record.stripeSubscriptionId);
  const explicitProvider = toSubscriptionProvider(record.provider);
  const managedByStripe =
    toBoolean(record.managedByStripe) ?? Boolean(stripeCustomerId || stripeSubscriptionId || explicitProvider === 'STRIPE');
  const provider = explicitProvider ?? (managedByStripe ? 'STRIPE' : defaults.provider);
  const totals = calculateTotals(monthlyBasePrice, monthlySeatPrice, resolvedSeatCount);

  return {
    status: toSubscriptionStatus(record.status) ?? defaults.status,
    provider,
    managedByStripe,
    billingCycle: toBillingCycle(record.billingCycle) ?? defaults.billingCycle,
    seatCount: resolvedSeatCount,
    monthlyBasePrice,
    monthlySeatPrice,
    estimatedMonthlyTotal: totals.estimatedMonthlyTotal,
    estimatedAnnualRunRate: totals.estimatedAnnualRunRate,
    renewsAt: toIsoDate(record.renewsAt) ?? defaults.renewsAt,
    trialEndsAt: toIsoDate(record.trialEndsAt) ?? defaults.trialEndsAt,
    autoRenew: toBoolean(record.autoRenew) ?? defaults.autoRenew,
    stripeCustomerId,
    stripeSubscriptionId,
    stripeCurrentPeriodEnd: toIsoDate(record.stripeCurrentPeriodEnd),
  };
};

export const buildDefaultOrganizationSettings = (plan: PlanType, seatCount = 1) =>
  ({
    subscription: defaultTenantSubscription(plan, seatCount),
  }) satisfies JsonRecord;

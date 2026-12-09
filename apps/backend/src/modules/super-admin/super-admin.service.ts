import { superAdminPrismaClient } from '@/prisma/super-admin.client';
import { env } from '@/config/env';
import { healthService } from '@/health/health.service';
import { Prisma } from '@prisma/client';
import Stripe from 'stripe';
import type {
  BillingCycle,
  PlanType,
  StripeProrationBehavior,
  SuperAdminBillingEntry,
  SuperAdminCommercialOverview,
  SuperAdminCommercialProfile,
  SuperAdminCommercialUpdateSchema,
  SuperAdminStripeCatalogCoverage,
  SuperAdminStripeBillingSession,
  SuperAdminSubscriptionPreview,
  SuperAdminSubscriptionPreviewSchema,
  SuperAdminSubscriptionCheckoutSchema,
  SuperAdminSubscriptionPortalSchema,
  SuperAdminSubscriptionSyncSchema,
  SuperAdminSystemHealth,
  SubscriptionStatus,
} from '@/types/models.types';
import {
  defaultTenantSubscription,
  readOrganizationSettings,
  resolveTenantBranding,
  resolveTenantFeatureFlags,
  resolveTenantSubscription,
} from '@/modules/organizations/tenant-settings.utils';
import { ConflictError, NotFoundError, ServiceUnavailableError } from '@/shared/domain/domain.error';
import { getStripeClient } from '@/services/stripe.client';

const organizationSelect = Prisma.validator<Prisma.OrganizationSelect>()({
  id: true,
  name: true,
  slug: true,
  timezone: true,
  plan: true,
  isActive: true,
  suspendedAt: true,
  deletedAt: true,
  billingEmail: true,
  settings: true,
  createdAt: true,
  updatedAt: true,
});

type OrganizationEntity = Prisma.OrganizationGetPayload<{ select: typeof organizationSelect }>;

const toMoney = (value: unknown) => {
  if (typeof value === 'number') {
    return value;
  }

  if (value && typeof value === 'object' && 'toNumber' in value && typeof value.toNumber === 'function') {
    return value.toNumber();
  }

  return 0;
};

const toOrganizationSummary = (organization: OrganizationEntity) => ({
  id: organization.id,
  name: organization.name,
  slug: organization.slug,
  timezone: organization.timezone,
  plan: organization.plan,
  isActive: organization.isActive,
  suspendedAt: organization.suspendedAt?.toISOString(),
  deletedAt: organization.deletedAt?.toISOString(),
  billingEmail: organization.billingEmail ?? undefined,
  settings: (organization.settings as Record<string, unknown> | null) ?? undefined,
  createdAt: organization.createdAt.toISOString(),
  updatedAt: organization.updatedAt.toISOString(),
});

const getOrganizationOrThrow = async (organizationId: string) => {
  const organization = await superAdminPrismaClient.organization.findUnique({
    where: {
      id: organizationId,
    },
    select: organizationSelect,
  });

  if (!organization) {
    throw new NotFoundError('Organizația nu există.', 'ORGANIZATION_NOT_FOUND');
  }

  return organization;
};

const getOrganizationAppConfigs = async (organizationId: string) =>
  superAdminPrismaClient.appConfig.findMany({
    where: {
      organizationId,
      key: {
        in: ['BRANDING', 'FEATURE_FLAGS'],
      },
    },
    select: {
      id: true,
      key: true,
      value: true,
    },
  });

const loadCommercialProfile = async (organizationId: string): Promise<SuperAdminCommercialProfile> => {
  const [organization, appConfigs, userCount] = await Promise.all([
    getOrganizationOrThrow(organizationId),
    getOrganizationAppConfigs(organizationId),
    superAdminPrismaClient.user.count({
      where: {
        organizationId,
      },
    }),
  ]);
  const settings = readOrganizationSettings(organization.settings);
  const configByKey = new Map(appConfigs.map((entry) => [entry.key, entry.value]));

  return {
    organization: toOrganizationSummary(organization),
    branding: resolveTenantBranding(configByKey.get('BRANDING'), organization.name, organization.slug),
    featureFlags: resolveTenantFeatureFlags(configByKey.get('FEATURE_FLAGS'), organization.plan),
    subscription: resolveTenantSubscription(settings.subscription, organization.plan, userCount),
  };
};

const getSubscriptionContext = async (organizationId: string) => {
  const organization = await getOrganizationOrThrow(organizationId);
  const settings = readOrganizationSettings(organization.settings);
  const userCount = await superAdminPrismaClient.user.count({
    where: {
      organizationId,
    },
  });

  return {
    organization,
    settings,
    subscription: resolveTenantSubscription(settings.subscription, organization.plan, userCount),
  };
};

const updateOrganizationSubscription = async (
  organizationId: string,
  existingSettings: Record<string, unknown>,
  subscriptionPatch: Record<string, unknown>,
  billingEmail?: string
) => {
  const currentSubscription = readOrganizationSettings(existingSettings.subscription);

  await superAdminPrismaClient.organization.update({
    where: {
      id: organizationId,
    },
    data: {
      ...(billingEmail !== undefined ? { billingEmail } : {}),
      settings: {
        ...existingSettings,
        subscription: {
          ...currentSubscription,
          ...subscriptionPatch,
        },
      } as Prisma.InputJsonValue,
    },
  });
};

const buildStripeReturnUrl = (baseUrl: string, state: 'success' | 'cancelled' | 'portal', organizationId: string, includeSessionId = false) => {
  const returnUrl = new URL(baseUrl);

  if (state === 'portal') {
    returnUrl.searchParams.set('saasStripePortal', 'returned');
  } else {
    returnUrl.searchParams.set('saasStripeCheckout', state);
  }

  returnUrl.searchParams.set('organizationId', organizationId);

  if (includeSessionId) {
    returnUrl.searchParams.set('session_id', '{CHECKOUT_SESSION_ID}');
  }

  return returnUrl.toString();
};

const billingIntervalForCycle = (billingCycle: BillingCycle): Stripe.PriceCreateParams.Recurring.Interval =>
  billingCycle === 'ANNUAL' ? 'year' : 'month';

const billingCycleMultiplier = (billingCycle: BillingCycle) => (billingCycle === 'ANNUAL' ? 12 : 1);

type StripeCatalogEntry = {
  basePriceId: string;
  seatPriceId: string;
};

const planCyclePairs: Array<{ plan: PlanType; billingCycle: BillingCycle }> = [
  { plan: 'BASIC', billingCycle: 'MONTHLY' },
  { plan: 'BASIC', billingCycle: 'ANNUAL' },
  { plan: 'PRO', billingCycle: 'MONTHLY' },
  { plan: 'PRO', billingCycle: 'ANNUAL' },
  { plan: 'ENTERPRISE', billingCycle: 'MONTHLY' },
  { plan: 'ENTERPRISE', billingCycle: 'ANNUAL' },
];

type StripeSubscriptionPricingInput = {
  plan: PlanType;
  organizationName: string;
  billingCycle: BillingCycle;
  seatCount: number;
  monthlyBasePrice: number;
  monthlySeatPrice: number;
};

const resolveStripeCatalogEntry = (plan: PlanType, billingCycle: BillingCycle): StripeCatalogEntry | undefined =>
  env.STRIPE_SAAS_PRICE_CATALOG?.[plan]?.[billingCycle];

const buildStripeCatalogCoverage = (): SuperAdminStripeCatalogCoverage[] =>
  planCyclePairs.map(({ plan, billingCycle }) => ({
    plan,
    billingCycle,
    supported: Boolean(resolveStripeCatalogEntry(plan, billingCycle)),
  }));

const describeProrationBehavior = (prorationBehavior: StripeProrationBehavior) => {
  if (prorationBehavior === 'always_invoice') {
    return 'Stripe va factura imediat diferențele de proration.';
  }

  if (prorationBehavior === 'none') {
    return 'Schimbarea nu va genera prorations pentru perioada curentă.';
  }

  return 'Stripe va calcula prorations și le va include la următoarea factură.';
};

const buildInlineStripePriceData = ({
  billingCycle,
  unitAmount,
  productName,
  description,
}: {
  billingCycle: BillingCycle;
  unitAmount: number;
  productName: string;
  description: string;
}) => ({
  currency: 'ron',
  unit_amount: Math.round(unitAmount * 100),
  recurring: {
    interval: billingIntervalForCycle(billingCycle),
  },
  product_data: {
    name: productName,
    description,
  },
});

const buildStripeCheckoutLineItems = (
  input: StripeSubscriptionPricingInput
): Array<Stripe.Checkout.SessionCreateParams.LineItem> => {
  const catalogEntry = resolveStripeCatalogEntry(input.plan, input.billingCycle);

  if (catalogEntry) {
    return [
      {
        quantity: 1,
        price: catalogEntry.basePriceId,
      },
      {
        quantity: input.seatCount,
        price: catalogEntry.seatPriceId,
      },
    ];
  }

  const cycleMultiplier = billingCycleMultiplier(input.billingCycle);

  return [
    {
      quantity: 1,
      price_data: buildInlineStripePriceData({
        billingCycle: input.billingCycle,
        unitAmount: input.monthlyBasePrice * cycleMultiplier,
        productName: `${input.plan} subscription`,
        description: `Abonament SaaS ${input.organizationName}`,
      }),
    },
    {
      quantity: input.seatCount,
      price_data: buildInlineStripePriceData({
        billingCycle: input.billingCycle,
        unitAmount: input.monthlySeatPrice * cycleMultiplier,
        productName: 'Operator seats',
        description: `Licențe utilizatori pentru ${input.organizationName}`,
      }),
    },
  ];
};

const buildStripeSubscriptionUpdateItems = (
  stripeSubscription: Stripe.Subscription,
  input: StripeSubscriptionPricingInput
): Array<Stripe.SubscriptionUpdateParams.Item> => {
  const baseSubscriptionItem = stripeSubscription.items.data[0];
  const seatSubscriptionItem = stripeSubscription.items.data[1];

  if (!baseSubscriptionItem) {
    throw new ServiceUnavailableError(
      'Subscription-ul Stripe nu conține item-ul principal de abonament.',
      'STRIPE_SUBSCRIPTION_ITEM_MISSING'
    );
  }

  const catalogEntry = resolveStripeCatalogEntry(input.plan, input.billingCycle);

  if (!catalogEntry) {
    throw new ConflictError(
      'Catalogul Stripe pentru planul și ciclul de facturare selectate nu este configurat.',
      'STRIPE_PRICE_CATALOG_MISSING'
    );
  }

  const baseItem: Stripe.SubscriptionUpdateParams.Item = {
    id: baseSubscriptionItem.id,
    price: catalogEntry.basePriceId,
    quantity: 1,
    metadata: {
      billingComponent: 'base',
      plan: input.plan,
    },
  };

  const seatItem: Stripe.SubscriptionUpdateParams.Item = {
    ...(seatSubscriptionItem ? { id: seatSubscriptionItem.id } : {}),
    price: catalogEntry.seatPriceId,
    quantity: input.seatCount,
    metadata: {
      billingComponent: 'seat',
      plan: input.plan,
    },
  };

  return [
    baseItem,
    seatItem,
    ...stripeSubscription.items.data.slice(2).map((item) => ({
      id: item.id,
      deleted: true,
    })),
  ];
};

const syncStripeCustomerBillingEmail = async (stripeCustomerId: string, billingEmail?: string) => {
  if (!billingEmail) {
    return;
  }

  await getStripeClient().customers.update(stripeCustomerId, {
    email: billingEmail,
  });
};

const updateManagedStripeSubscription = async ({
  organizationId,
  organizationName,
  organizationSlug,
  stripeCustomerId,
  stripeSubscriptionId,
  billingEmail,
  plan,
  billingCycle,
  seatCount,
  autoRenew,
  monthlyBasePrice,
  monthlySeatPrice,
  prorationBehavior,
}: {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  stripeCustomerId?: string;
  stripeSubscriptionId: string;
  billingEmail?: string;
  plan: PlanType;
  billingCycle: BillingCycle;
  seatCount: number;
  autoRenew: boolean;
  monthlyBasePrice: number;
  monthlySeatPrice: number;
  prorationBehavior: StripeProrationBehavior;
}) => {
  if (stripeCustomerId) {
    await syncStripeCustomerBillingEmail(stripeCustomerId, billingEmail);
  }

  const stripeSubscription = await getStripeClient().subscriptions.retrieve(stripeSubscriptionId);

  await getStripeClient().subscriptions.update(stripeSubscriptionId, {
    cancel_at_period_end: !autoRenew,
    proration_behavior: prorationBehavior,
    metadata: {
      organizationId,
      organizationSlug,
      plan,
      seatCount: String(seatCount),
      billingCycle,
    },
    items: buildStripeSubscriptionUpdateItems(stripeSubscription, {
      plan,
      organizationName,
      billingCycle,
      seatCount,
      monthlyBasePrice,
      monthlySeatPrice,
    }),
  });
};

const mapStripeSubscriptionStatus = (status: Stripe.Subscription.Status): SubscriptionStatus => {
  if (status === 'trialing') {
    return 'TRIAL';
  }

  if (status === 'active') {
    return 'ACTIVE';
  }

  if (status === 'past_due' || status === 'unpaid') {
    return 'PAST_DUE';
  }

  return 'CANCELLED';
};

const resolveStripeBillingCycle = (subscription: Stripe.Subscription, fallback: BillingCycle): BillingCycle => {
  const interval = subscription.items.data[0]?.price.recurring?.interval;

  if (interval === 'year') {
    return 'ANNUAL';
  }

  if (interval === 'month') {
    return 'MONTHLY';
  }

  return subscription.metadata.billingCycle === 'ANNUAL' ? 'ANNUAL' : subscription.metadata.billingCycle === 'MONTHLY' ? 'MONTHLY' : fallback;
};

const resolveStripeSeatCount = (subscription: Stripe.Subscription, fallback: number) => {
  const parsedSeatCount = Number(subscription.metadata.seatCount);

  if (Number.isInteger(parsedSeatCount) && parsedSeatCount > 0) {
    return parsedSeatCount;
  }

  return fallback;
};

const resolveStripeCurrentPeriodEnd = (subscription: Stripe.Subscription) => {
  const currentPeriodEnd = subscription.items.data.reduce((latestTimestamp, item) => {
    if (typeof item.current_period_end === 'number' && item.current_period_end > latestTimestamp) {
      return item.current_period_end;
    }

    return latestTimestamp;
  }, 0);

  return currentPeriodEnd > 0 ? new Date(currentPeriodEnd * 1000).toISOString() : undefined;
};

const findOrganizationIdByStripeReference = async (stripeCustomerId?: string, stripeSubscriptionId?: string) => {
  if (!stripeCustomerId && !stripeSubscriptionId) {
    return undefined;
  }

  const organizations = await superAdminPrismaClient.organization.findMany({
    select: {
      id: true,
      settings: true,
    },
  });

  for (const organization of organizations) {
    const settings = readOrganizationSettings(organization.settings);
    const subscription = readOrganizationSettings(settings.subscription);

    if (
      (stripeCustomerId && subscription.stripeCustomerId === stripeCustomerId) ||
      (stripeSubscriptionId && subscription.stripeSubscriptionId === stripeSubscriptionId)
    ) {
      return organization.id;
    }
  }

  return undefined;
};

const ensureStripeCustomer = async (organizationId: string) => {
  const context = await getSubscriptionContext(organizationId);

  if (context.subscription.stripeCustomerId) {
    return {
      context,
      stripeCustomerId: context.subscription.stripeCustomerId,
    };
  }

  const stripeCustomer = await getStripeClient().customers.create({
    email: context.organization.billingEmail ?? undefined,
    name: context.organization.name,
    metadata: {
      organizationId,
      organizationSlug: context.organization.slug,
      plan: context.organization.plan,
    },
  });

  await updateOrganizationSubscription(
    organizationId,
    context.settings,
    {
      provider: 'STRIPE',
      managedByStripe: true,
      stripeCustomerId: stripeCustomer.id,
    },
    context.organization.billingEmail ?? undefined
  );

  return {
    context,
    stripeCustomerId: stripeCustomer.id,
  };
};

export const superAdminService = {
  async getBillingOverview(): Promise<SuperAdminBillingEntry[]> {
    const organizations = await superAdminPrismaClient.organization.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        slug: true,
        payments: {
          select: {
            amount: true,
            status: true,
            paidAt: true,
          },
        },
      },
    });

    const since = Date.now() - 30 * 24 * 60 * 60 * 1000;

    return organizations.map((organization) => {
      const completedPayments = organization.payments.filter((payment) => payment.status === 'COMPLETED');
      const refundedPayments = organization.payments.filter((payment) => payment.status === 'REFUNDED');

      return {
        organizationId: organization.id,
        organizationName: organization.name,
        organizationSlug: organization.slug,
        completedPayments: completedPayments.length,
        revenueTotal: completedPayments.reduce((sum, payment) => sum + toMoney(payment.amount), 0),
        revenueLast30Days: completedPayments
          .filter((payment) => payment.paidAt && new Date(payment.paidAt).getTime() >= since)
          .reduce((sum, payment) => sum + toMoney(payment.amount), 0),
        refundedPayments: refundedPayments.length,
      };
    });
  },

  async getSystemHealth(): Promise<SuperAdminSystemHealth> {
    const [health, organizationCount, activeOrganizationCount, totalUsers, totalDrivers, totalRides] = await Promise.all([
      healthService.getDetailedHealth(),
      superAdminPrismaClient.organization.count(),
      superAdminPrismaClient.organization.count({
        where: {
          isActive: true,
          deletedAt: null,
        },
      }),
      superAdminPrismaClient.user.count(),
      superAdminPrismaClient.driver.count(),
      superAdminPrismaClient.ride.count(),
    ]);

    return {
      status: health.status,
      databaseLatencyMs: health.databaseLatencyMs,
      redisLatencyMs: health.redisLatencyMs,
      organizationCount,
      activeOrganizationCount,
      totalUsers,
      totalDrivers,
      totalRides,
    };
  },

  async getCommercialOverview(): Promise<SuperAdminCommercialOverview> {
    const organizations = await superAdminPrismaClient.organization.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        isActive: true,
        settings: true,
        payments: {
          select: {
            amount: true,
            status: true,
            paidAt: true,
          },
        },
        appConfigs: {
          where: {
            key: 'FEATURE_FLAGS',
          },
          select: {
            key: true,
            value: true,
          },
        },
        _count: {
          select: {
            users: true,
          },
        },
      },
    });

    const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const commercialOrganizations = organizations.map((organization) => {
      const settings = readOrganizationSettings(organization.settings);
      const featureFlags = resolveTenantFeatureFlags(organization.appConfigs[0]?.value, organization.plan);
      const subscription = resolveTenantSubscription(settings.subscription, organization.plan, organization._count.users);
      const completedPayments = organization.payments.filter((payment) => payment.status === 'COMPLETED');
      const revenueLast30Days = completedPayments
        .filter((payment) => payment.paidAt && new Date(payment.paidAt).getTime() >= since)
        .reduce((sum, payment) => sum + toMoney(payment.amount), 0);
      const lifetimeRevenue = completedPayments.reduce((sum, payment) => sum + toMoney(payment.amount), 0);
      const monthlyRecurringRevenue =
        subscription.status === 'ACTIVE' || subscription.status === 'PAST_DUE' ? subscription.estimatedMonthlyTotal : 0;

      return {
        organizationId: organization.id,
        organizationName: organization.name,
        organizationSlug: organization.slug,
        plan: organization.plan,
        isActive: organization.isActive,
        subscriptionStatus: subscription.status,
        subscriptionProvider: subscription.provider,
        managedByStripe: subscription.managedByStripe,
        billingCycle: subscription.billingCycle,
        seatCount: subscription.seatCount,
        monthlyRecurringRevenue,
        revenueLast30Days,
        lifetimeRevenue,
        featureFlagsEnabled: Object.values(featureFlags).filter(Boolean).length,
      };
    });

    const summary = commercialOrganizations.reduce(
      (accumulator, organization) => {
        accumulator.organizationCount += 1;
        if (organization.isActive) {
          accumulator.activeOrganizationCount += 1;
        }

        if (organization.subscriptionStatus === 'TRIAL') {
          accumulator.trialOrganizations += 1;
        }

        if (organization.subscriptionStatus === 'ACTIVE' || organization.subscriptionStatus === 'PAST_DUE') {
          accumulator.paidOrganizations += 1;
        }

        accumulator.monthlyRecurringRevenue += organization.monthlyRecurringRevenue;
        return accumulator;
      },
      {
        organizationCount: 0,
        activeOrganizationCount: 0,
        trialOrganizations: 0,
        paidOrganizations: 0,
        monthlyRecurringRevenue: 0,
        annualRunRate: 0,
      }
    );

    summary.annualRunRate = summary.monthlyRecurringRevenue * 12;

    const planDistribution = Array.from(
      commercialOrganizations.reduce((accumulator, organization) => {
        const currentEntry = accumulator.get(organization.plan) ?? {
          plan: organization.plan,
          organizations: 0,
          monthlyRecurringRevenue: 0,
        };

        currentEntry.organizations += 1;
        currentEntry.monthlyRecurringRevenue += organization.monthlyRecurringRevenue;
        accumulator.set(organization.plan, currentEntry);
        return accumulator;
      }, new Map<PlanType, { plan: PlanType; organizations: number; monthlyRecurringRevenue: number }>())
    ).map(([, entry]) => entry);

    return {
      summary,
      planDistribution,
      organizations: commercialOrganizations,
    };
  },

  async getCommercialProfile(organizationId: string): Promise<SuperAdminCommercialProfile> {
    return loadCommercialProfile(organizationId);
  },

  async previewSubscriptionChange(
    organizationId: string,
    input: SuperAdminSubscriptionPreviewSchema
  ): Promise<SuperAdminSubscriptionPreview> {
    const context = await getSubscriptionContext(organizationId);
    const desiredSubscription = defaultTenantSubscription(input.plan, input.seatCount);
    const desiredCatalogSupported = Boolean(resolveStripeCatalogEntry(input.plan, input.billingCycle));
    const requiresCatalogForManagedUpdate =
      context.subscription.managedByStripe && context.subscription.status !== 'CANCELLED';
    const executionPath =
      context.subscription.managedByStripe && context.subscription.status !== 'CANCELLED'
        ? 'STRIPE_UPDATE'
        : context.subscription.provider === 'STRIPE'
          ? 'STRIPE_CHECKOUT'
          : 'MANUAL';

    return {
      currentPlan: context.organization.plan,
      nextPlan: input.plan,
      currentBillingCycle: context.subscription.billingCycle,
      nextBillingCycle: input.billingCycle,
      currentSeatCount: context.subscription.seatCount,
      nextSeatCount: input.seatCount,
      currentMonthlyRecurringRevenue: context.subscription.estimatedMonthlyTotal,
      nextMonthlyRecurringRevenue: desiredSubscription.estimatedMonthlyTotal,
      monthlyRecurringRevenueDelta: desiredSubscription.estimatedMonthlyTotal - context.subscription.estimatedMonthlyTotal,
      annualRunRateDelta: desiredSubscription.estimatedAnnualRunRate - context.subscription.estimatedAnnualRunRate,
      prorationBehavior: input.stripeProrationBehavior ?? 'create_prorations',
      prorationLabel: describeProrationBehavior(input.stripeProrationBehavior ?? 'create_prorations'),
      executionPath,
      desiredCatalogSupported,
      requiresCatalogForManagedUpdate,
      canApplyManagedUpdate: !requiresCatalogForManagedUpdate || desiredCatalogSupported,
      checkoutUsesCatalog: desiredCatalogSupported,
      catalogCoverage: buildStripeCatalogCoverage(),
    };
  },

  async updateCommercialProfile(
    organizationId: string,
    input: SuperAdminCommercialUpdateSchema
  ): Promise<SuperAdminCommercialProfile> {
    const organization = await getOrganizationOrThrow(organizationId);
    const currentSettings = readOrganizationSettings(organization.settings);
    const currentSubscription = readOrganizationSettings(currentSettings.subscription);
    const resolvedCurrentSubscription = resolveTenantSubscription(
      currentSettings.subscription,
      organization.plan,
      input.subscription.seatCount
    );
    const desiredSubscriptionPricing = defaultTenantSubscription(input.plan, input.subscription.seatCount);

    if (
      resolvedCurrentSubscription.managedByStripe &&
      resolvedCurrentSubscription.stripeSubscriptionId &&
      resolvedCurrentSubscription.status !== 'CANCELLED'
    ) {
      await updateManagedStripeSubscription({
        organizationId,
        organizationName: organization.name,
        organizationSlug: organization.slug,
        stripeCustomerId: resolvedCurrentSubscription.stripeCustomerId,
        stripeSubscriptionId: resolvedCurrentSubscription.stripeSubscriptionId,
        billingEmail: input.billingEmail,
        plan: input.plan,
        billingCycle: input.subscription.billingCycle,
        seatCount: input.subscription.seatCount,
        autoRenew: input.subscription.autoRenew,
        monthlyBasePrice: desiredSubscriptionPricing.monthlyBasePrice,
        monthlySeatPrice: desiredSubscriptionPricing.monthlySeatPrice,
        prorationBehavior: input.stripeProrationBehavior ?? 'create_prorations',
      });
    }

    await superAdminPrismaClient.organization.update({
      where: {
        id: organizationId,
      },
      data: {
        plan: input.plan,
        isActive: input.isActive,
        suspendedAt: input.isActive ? null : organization.suspendedAt ?? new Date(),
        billingEmail: input.billingEmail,
        settings: {
          ...currentSettings,
          subscription: {
            ...currentSubscription,
            ...input.subscription,
            monthlyBasePrice: desiredSubscriptionPricing.monthlyBasePrice,
            monthlySeatPrice: desiredSubscriptionPricing.monthlySeatPrice,
          },
        } as Prisma.InputJsonValue,
      },
    });

    const appConfigs = await getOrganizationAppConfigs(organizationId);
    const brandingConfig = appConfigs.find((entry) => entry.key === 'BRANDING');
    const featureFlagsConfig = appConfigs.find((entry) => entry.key === 'FEATURE_FLAGS');

    await Promise.all([
      brandingConfig
        ? superAdminPrismaClient.appConfig.update({
            where: {
              id: brandingConfig.id,
            },
            data: {
              value: input.branding as Prisma.InputJsonValue,
            },
          })
        : superAdminPrismaClient.appConfig.create({
            data: {
              key: 'BRANDING',
              organizationId,
              value: input.branding as Prisma.InputJsonValue,
            },
          }),
      featureFlagsConfig
        ? superAdminPrismaClient.appConfig.update({
            where: {
              id: featureFlagsConfig.id,
            },
            data: {
              value: input.featureFlags as Prisma.InputJsonValue,
            },
          })
        : superAdminPrismaClient.appConfig.create({
            data: {
              key: 'FEATURE_FLAGS',
              organizationId,
              value: input.featureFlags as Prisma.InputJsonValue,
            },
      }),
    ]);

    if (resolvedCurrentSubscription.managedByStripe && resolvedCurrentSubscription.stripeSubscriptionId) {
      return superAdminService.syncStripeSubscriptionState(organizationId, {
        subscriptionId: resolvedCurrentSubscription.stripeSubscriptionId,
      });
    }

    return loadCommercialProfile(organizationId);
  },

  async createStripeSubscriptionCheckoutSession(
    organizationId: string,
    input: SuperAdminSubscriptionCheckoutSchema
  ): Promise<SuperAdminStripeBillingSession> {
    const { context, stripeCustomerId } = await ensureStripeCustomer(organizationId);

    if (context.subscription.managedByStripe && context.subscription.stripeSubscriptionId && context.subscription.status !== 'CANCELLED') {
      throw new ConflictError(
        'Organizația are deja un abonament gestionat prin Stripe. Deschide Billing Portal pentru modificări.',
        'SUBSCRIPTION_ALREADY_MANAGED_BY_STRIPE'
      );
    }

    const stripeSession = await getStripeClient().checkout.sessions.create({
      mode: 'subscription',
      customer: stripeCustomerId,
      client_reference_id: organizationId,
      success_url: buildStripeReturnUrl(input.returnUrl, 'success', organizationId, true),
      cancel_url: buildStripeReturnUrl(input.returnUrl, 'cancelled', organizationId),
      allow_promotion_codes: true,
      customer_update: {
        address: 'auto',
        name: 'auto',
      },
      metadata: {
        organizationId,
        organizationSlug: context.organization.slug,
        plan: context.organization.plan,
        seatCount: String(context.subscription.seatCount),
        billingCycle: context.subscription.billingCycle,
      },
      subscription_data: {
        metadata: {
          organizationId,
          organizationSlug: context.organization.slug,
          plan: context.organization.plan,
          seatCount: String(context.subscription.seatCount),
          billingCycle: context.subscription.billingCycle,
        },
        ...(context.subscription.status === 'TRIAL' && context.subscription.trialEndsAt
          ? {
              trial_end: Math.floor(new Date(context.subscription.trialEndsAt).getTime() / 1000),
            }
          : {}),
      },
      line_items: buildStripeCheckoutLineItems({
        plan: context.organization.plan,
        organizationName: context.organization.name,
        billingCycle: context.subscription.billingCycle,
        seatCount: context.subscription.seatCount,
        monthlyBasePrice: context.subscription.monthlyBasePrice,
        monthlySeatPrice: context.subscription.monthlySeatPrice,
      }),
    });

    if (!stripeSession.url) {
      throw new ServiceUnavailableError('Stripe nu a returnat un URL valid pentru checkout.', 'STRIPE_CHECKOUT_URL_MISSING');
    }

    await updateOrganizationSubscription(organizationId, context.settings, {
      provider: 'STRIPE',
      managedByStripe: true,
      stripeCustomerId,
    });

    return {
      url: stripeSession.url,
      sessionId: stripeSession.id,
    };
  },

  async createStripeBillingPortalSession(
    organizationId: string,
    input: SuperAdminSubscriptionPortalSchema
  ): Promise<SuperAdminStripeBillingSession> {
    const context = await getSubscriptionContext(organizationId);

    if (!context.subscription.stripeCustomerId) {
      throw new ConflictError(
        'Organizația nu are încă un customer Stripe asociat. Creează mai întâi un checkout de abonament.',
        'STRIPE_CUSTOMER_MISSING'
      );
    }

    const stripeSession = await getStripeClient().billingPortal.sessions.create({
      customer: context.subscription.stripeCustomerId,
      return_url: buildStripeReturnUrl(input.returnUrl, 'portal', organizationId),
    });

    return {
      url: stripeSession.url,
    };
  },

  async syncStripeSubscriptionState(
    organizationId: string,
    input: SuperAdminSubscriptionSyncSchema = {}
  ): Promise<SuperAdminCommercialProfile> {
    const context = await getSubscriptionContext(organizationId);
    let stripeCustomerId = context.subscription.stripeCustomerId;
    let billingEmail = context.organization.billingEmail ?? undefined;
    let subscriptionId = input.subscriptionId?.trim() || context.subscription.stripeSubscriptionId;

    if (input.checkoutSessionId?.trim()) {
      const checkoutSession = await getStripeClient().checkout.sessions.retrieve(input.checkoutSessionId.trim());

      if (checkoutSession.metadata?.organizationId && checkoutSession.metadata.organizationId !== organizationId) {
        throw new ConflictError('Checkout session-ul Stripe nu aparține organizației selectate.', 'STRIPE_SESSION_ORGANIZATION_MISMATCH');
      }

      if (!checkoutSession.subscription) {
        throw new ConflictError('Checkout session-ul Stripe nu conține un abonament sincronizabil.', 'STRIPE_SUBSCRIPTION_MISSING');
      }

      subscriptionId =
        typeof checkoutSession.subscription === 'string' ? checkoutSession.subscription : checkoutSession.subscription.id;
      stripeCustomerId =
        typeof checkoutSession.customer === 'string'
          ? checkoutSession.customer
          : checkoutSession.customer?.id ?? stripeCustomerId;
      billingEmail = checkoutSession.customer_details?.email ?? billingEmail;
    }

    if (!subscriptionId) {
      throw new ConflictError(
        'Nu există încă un abonament Stripe asociat organizației. Pornește mai întâi checkout-ul de abonament.',
        'STRIPE_SUBSCRIPTION_MISSING'
      );
    }

    const stripeSubscription = await getStripeClient().subscriptions.retrieve(subscriptionId);

    if (stripeSubscription.metadata.organizationId && stripeSubscription.metadata.organizationId !== organizationId) {
      throw new ConflictError('Abonamentul Stripe aparține altei organizații.', 'STRIPE_SUBSCRIPTION_ORGANIZATION_MISMATCH');
    }

    stripeCustomerId =
      typeof stripeSubscription.customer === 'string'
        ? stripeSubscription.customer
        : stripeSubscription.customer?.id ?? stripeCustomerId;

    const stripeCurrentPeriodEnd = resolveStripeCurrentPeriodEnd(stripeSubscription);
    const stripeTrialEnd = stripeSubscription.trial_end ? new Date(stripeSubscription.trial_end * 1000).toISOString() : undefined;

    await updateOrganizationSubscription(
      organizationId,
      context.settings,
      {
        provider: 'STRIPE',
        managedByStripe: true,
        stripeCustomerId,
        stripeSubscriptionId: stripeSubscription.id,
        stripeCurrentPeriodEnd,
        status: mapStripeSubscriptionStatus(stripeSubscription.status),
        billingCycle: resolveStripeBillingCycle(stripeSubscription, context.subscription.billingCycle),
        seatCount: resolveStripeSeatCount(stripeSubscription, context.subscription.seatCount),
        autoRenew: !stripeSubscription.cancel_at_period_end,
        renewsAt: stripeCurrentPeriodEnd,
        trialEndsAt: stripeTrialEnd,
      },
      billingEmail
    );

    return loadCommercialProfile(organizationId);
  },

  async handleStripeSubscriptionWebhook(event: Stripe.Event) {
    switch (event.type) {
      case 'checkout.session.completed': {
        const checkoutSession = event.data.object as Stripe.Checkout.Session;

        if (checkoutSession.mode !== 'subscription') {
          return {
            applied: false,
            ignoredReason: 'checkout_session_not_subscription',
          };
        }

        const organizationId =
          checkoutSession.metadata?.organizationId ??
          checkoutSession.client_reference_id ??
          (await findOrganizationIdByStripeReference(
            typeof checkoutSession.customer === 'string' ? checkoutSession.customer : checkoutSession.customer?.id,
            typeof checkoutSession.subscription === 'string' ? checkoutSession.subscription : checkoutSession.subscription?.id
          ));

        if (!organizationId) {
          return {
            applied: false,
            ignoredReason: 'organization_not_resolved',
          };
        }

        await superAdminService.syncStripeSubscriptionState(organizationId, {
          checkoutSessionId: checkoutSession.id,
        });

        return {
          applied: true,
        };
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const stripeSubscription = event.data.object as Stripe.Subscription;
        const organizationId =
          stripeSubscription.metadata.organizationId ??
          (await findOrganizationIdByStripeReference(
            typeof stripeSubscription.customer === 'string' ? stripeSubscription.customer : stripeSubscription.customer?.id,
            stripeSubscription.id
          ));

        if (!organizationId) {
          return {
            applied: false,
            ignoredReason: 'organization_not_resolved',
          };
        }

        await superAdminService.syncStripeSubscriptionState(organizationId, {
          subscriptionId: stripeSubscription.id,
        });

        return {
          applied: true,
        };
      }
      default:
        return {
          applied: false,
          ignoredReason: 'unsupported_subscription_event',
        };
    }
  },
};

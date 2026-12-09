import { Prisma, PlanType, UserRole } from '@prisma/client';
import { superAdminPrismaClient } from '@/prisma/super-admin.client';
import { ConflictError, NotFoundError } from '@/shared/domain/domain.error';
import { getRequestContext } from '@/shared/request-context';
import type { OrganizationStats, OrganizationSummary } from '@/types/models.types';
import { mapUserRecord, userSelectFields } from '@/repositories/mappers';
import {
  buildDefaultOrganizationSettings,
  defaultTenantBranding,
  defaultTenantFeatureFlags,
} from '@/modules/organizations/tenant-settings.utils';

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

type OrganizationWriteInput = {
  name: string;
  slug: string;
  timezone?: string;
  plan: PlanType;
  billingEmail?: string;
  settings?: Record<string, unknown>;
};

type SelfServiceOrganizationRegistrationInput = OrganizationWriteInput & {
  adminEmail: string;
  passwordHash: string;
};

const toNumber = (value: Prisma.Decimal | number | null | undefined) => {
  if (value === null || value === undefined) {
    return 0;
  }

  return Number(value);
};

const toOrganizationSummary = (organization: OrganizationEntity): OrganizationSummary => ({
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

const defaultAppConfigEntries = (organizationName: string, slug: string, plan: PlanType) => [
  {
    key: 'BRANDING',
    value: defaultTenantBranding(organizationName, slug),
  },
  {
    key: 'FEATURE_FLAGS',
    value: defaultTenantFeatureFlags(plan),
  },
];

const toOptionalJson = (value?: Record<string, unknown>) =>
  value ? (value as Prisma.InputJsonValue) : undefined;

const createOrganizationAuditLog = async (
  action: string,
  entityId: string,
  organizationId: string | null,
  newData?: Prisma.InputJsonValue,
  oldData?: Prisma.InputJsonValue
) => {
  const requestContext = getRequestContext();

  await superAdminPrismaClient.auditLog.create({
    data: {
      action,
      entityType: 'Organization',
      entityId,
      userId: requestContext?.userId,
      organizationId: organizationId ?? undefined,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      oldData,
      newData,
    },
  });
};

const ensureOrganization = async (organizationId: string) => {
  const organization = await superAdminPrismaClient.organization.findUnique({
    where: { id: organizationId },
    select: organizationSelect,
  });

  if (!organization) {
    throw new NotFoundError('Organizația nu există.', 'ORGANIZATION_NOT_FOUND');
  }

  return organization;
};

const createOrganizationRecord = async (
  tx: Prisma.TransactionClient,
  input: OrganizationWriteInput
) =>
  tx.organization.create({
    data: {
      name: input.name,
      slug: input.slug,
      timezone: input.timezone,
      plan: input.plan,
      isActive: true,
      suspendedAt: null,
      deletedAt: null,
      billingEmail: input.billingEmail,
      settings: toOptionalJson(input.settings) ?? (buildDefaultOrganizationSettings(input.plan) as Prisma.InputJsonValue),
    },
    select: organizationSelect,
  });

const assertOrganizationSlugAvailable = async (slug: string, organizationId?: string) => {
  const existingOrganization = await superAdminPrismaClient.organization.findFirst({
    where: {
      slug,
      ...(organizationId ? { id: { not: organizationId } } : {}),
    },
    select: { id: true },
  });

  if (existingOrganization) {
    throw new ConflictError('Slug-ul organizației este deja folosit.', 'ORGANIZATION_SLUG_CONFLICT');
  }
};

const assertUserEmailAvailable = async (email: string) => {
  const existingUser = await superAdminPrismaClient.user.findUnique({
    where: {
      email,
    },
    select: { id: true },
  });

  if (existingUser) {
    throw new ConflictError('Există deja un cont cu acest email.', 'USER_EMAIL_CONFLICT');
  }
};

export const organizationsService = {
  async listOrganizations() {
    const organizations = await superAdminPrismaClient.organization.findMany({
      orderBy: [{ deletedAt: 'asc' }, { createdAt: 'desc' }],
      select: organizationSelect,
    });

    return organizations.map(toOrganizationSummary);
  },

  async getOrganizationById(organizationId: string) {
    return toOrganizationSummary(await ensureOrganization(organizationId));
  },

  async createOrganization(input: OrganizationWriteInput) {
    await assertOrganizationSlugAvailable(input.slug);

    const organization = await superAdminPrismaClient.$transaction(async (tx) => {
      const createdOrganization = await createOrganizationRecord(tx, input);

      await tx.appConfig.createMany({
        data: defaultAppConfigEntries(input.name, input.slug, input.plan).map((entry) => ({
          key: entry.key,
          value: entry.value,
          organizationId: createdOrganization.id,
        })),
      });

      return createdOrganization;
    });

    await createOrganizationAuditLog(
      'ORGANIZATION_CREATED',
      organization.id,
      organization.id,
      toOptionalJson({
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        isActive: organization.isActive,
      })
    );

    return toOrganizationSummary(organization);
  },

  async registerSelfServiceOrganization(input: SelfServiceOrganizationRegistrationInput) {
    await Promise.all([assertOrganizationSlugAvailable(input.slug), assertUserEmailAvailable(input.adminEmail)]);

    const { organization, user } = await superAdminPrismaClient.$transaction(async (tx) => {
      const createdOrganization = await createOrganizationRecord(tx, input);

      await tx.appConfig.createMany({
        data: defaultAppConfigEntries(input.name, input.slug, input.plan).map((entry) => ({
          key: entry.key,
          value: entry.value,
          organizationId: createdOrganization.id,
        })),
      });

      const createdUser = await tx.user.create({
        data: {
          email: input.adminEmail,
          passwordHash: input.passwordHash,
          role: UserRole.ORG_ADMIN,
          isActive: true,
          lastLoginAt: new Date(),
          organizationId: createdOrganization.id,
        },
        select: userSelectFields,
      });

      return {
        organization: createdOrganization,
        user: mapUserRecord(createdUser),
      };
    });

    await createOrganizationAuditLog(
      'ORGANIZATION_SELF_SERVICE_CREATED',
      organization.id,
      organization.id,
      toOptionalJson({
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        adminEmail: user.email,
      })
    );

    return {
      organization: toOrganizationSummary(organization),
      user,
    };
  },

  async updateOrganization(organizationId: string, input: Partial<OrganizationWriteInput>) {
    await ensureOrganization(organizationId);

    if (input.slug) {
      await assertOrganizationSlugAvailable(input.slug, organizationId);
    }

    const organization = await superAdminPrismaClient.organization.update({
      where: { id: organizationId },
      data: {
        name: input.name,
        slug: input.slug,
        timezone: input.timezone,
        plan: input.plan,
        billingEmail: input.billingEmail,
        settings: toOptionalJson(input.settings),
      },
      select: organizationSelect,
    });

    await createOrganizationAuditLog(
      'ORGANIZATION_UPDATED',
      organization.id,
      organization.id,
      toOptionalJson({
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        isActive: organization.isActive,
      })
    );

    return toOrganizationSummary(organization);
  },

  async suspendOrganization(organizationId: string) {
    await ensureOrganization(organizationId);

    const organization = await superAdminPrismaClient.organization.update({
      where: { id: organizationId },
      data: {
        isActive: false,
        suspendedAt: new Date(),
      },
      select: organizationSelect,
    });

    await createOrganizationAuditLog(
      'ORGANIZATION_SUSPENDED',
      organization.id,
      organization.id,
      toOptionalJson({
        isActive: organization.isActive,
        suspendedAt: organization.suspendedAt?.toISOString(),
      })
    );

    return toOrganizationSummary(organization);
  },

  async archiveOrganization(organizationId: string) {
    await ensureOrganization(organizationId);

    const organization = await superAdminPrismaClient.organization.update({
      where: { id: organizationId },
      data: {
        isActive: false,
        deletedAt: new Date(),
      },
      select: organizationSelect,
    });

    await createOrganizationAuditLog(
      'ORGANIZATION_ARCHIVED',
      organization.id,
      organization.id,
      toOptionalJson({
        isActive: organization.isActive,
        deletedAt: organization.deletedAt?.toISOString(),
      })
    );

    return toOrganizationSummary(organization);
  },

  async getOrganizationStats(organizationId: string): Promise<OrganizationStats> {
    await ensureOrganization(organizationId);

    const [
      userCount,
      driverCounts,
      activeDrivers,
      vehicleCounts,
      activeVehicles,
      rideCounts,
      revenueAggregate,
      revenueLast30Aggregate,
      pendingReviewDrivers,
      pendingPayments,
    ] =
      await Promise.all([
        superAdminPrismaClient.user.count({
          where: { organizationId },
        }),
        superAdminPrismaClient.driver.aggregate({
          where: { organizationId },
          _count: { _all: true },
        }),
        superAdminPrismaClient.driver.count({
          where: {
            organizationId,
            status: {
              in: ['DISPONIBIL', 'PENDING_RESPONSE', 'DRIVER_ON_WAY', 'IN_CURSA'],
            },
          },
        }),
        superAdminPrismaClient.vehicle.aggregate({
          where: { organizationId },
          _count: { _all: true },
        }),
        superAdminPrismaClient.vehicle.count({
          where: {
            organizationId,
            status: 'ACTIV',
          },
        }),
        superAdminPrismaClient.ride.groupBy({
          by: ['status'],
          where: { organizationId },
          _count: { _all: true },
        }),
        superAdminPrismaClient.payment.aggregate({
          where: {
            organizationId,
            status: 'COMPLETED',
          },
          _sum: {
            amount: true,
          },
        }),
        superAdminPrismaClient.payment.aggregate({
          where: {
            organizationId,
            status: 'COMPLETED',
            paidAt: {
              gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
            },
          },
          _sum: {
            amount: true,
          },
        }),
        superAdminPrismaClient.driver.count({
          where: {
            organizationId,
            onboardingStatus: 'PENDING_REVIEW',
          },
        }),
        superAdminPrismaClient.payment.count({
          where: {
            organizationId,
            status: 'PENDING',
          },
        }),
      ]);

    const rideStatusMap = new Map(rideCounts.map((entry) => [entry.status, entry._count._all]));

    return {
      organizationId,
      totalUsers: userCount,
      totalDrivers: driverCounts._count._all,
      activeDrivers,
      totalVehicles: vehicleCounts._count._all,
      activeVehicles,
      totalRides: rideCounts.reduce((total, entry) => total + entry._count._all, 0),
      completedRides: rideStatusMap.get('COMPLETED') ?? 0,
      revenueTotal: toNumber(revenueAggregate._sum.amount),
      revenueLast30Days: toNumber(revenueLast30Aggregate._sum.amount),
      pendingReviewDrivers,
      pendingPayments,
    };
  },
};

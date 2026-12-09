import type { CurrentTenantSettings, TenantSettingsUpdateSchema } from '@taxi/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { superAdminPrismaClient } from '@/prisma/super-admin.client';
import { NotFoundError } from '@/shared/domain/domain.error';
import {
  readOrganizationSettings,
  resolveTenantBranding,
  resolveTenantFeatureFlags,
  resolveTenantSubscription,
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

const getOrganizationById = async (organizationId: string) => {
  const organization = await superAdminPrismaClient.organization.findUnique({
    where: {
      id: organizationId,
    },
    select: organizationSelect,
  });

  if (!organization) {
    throw new NotFoundError('Organizația curentă nu a fost găsită.', 'CURRENT_TENANT_NOT_FOUND');
  }

  return organization;
};

const loadCurrentSettings = async (organizationId: string): Promise<CurrentTenantSettings> => {
  const [organization, userCount, appConfigs] = await Promise.all([
    getOrganizationById(organizationId),
    prisma.user.count(),
    prisma.appConfig.findMany({
      where: {
        key: {
          in: ['BRANDING', 'FEATURE_FLAGS'],
        },
      },
      select: {
        key: true,
        value: true,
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

const findAppConfig = async (organizationId: string, key: 'BRANDING' | 'FEATURE_FLAGS') =>
  superAdminPrismaClient.appConfig.findFirst({
    where: {
      organizationId,
      key,
    },
    select: {
      id: true,
    },
  });

export const tenantService = {
  async getCurrentSettings(organizationId: string) {
    return loadCurrentSettings(organizationId);
  },

  /** Name, mark and colors only: every staff member's UI needs them, unlike the full settings. */
  async getBranding(organizationId: string) {
    return (await loadCurrentSettings(organizationId)).branding;
  },

  async updateCurrentSettings(organizationId: string, input: TenantSettingsUpdateSchema) {
    const organization = await getOrganizationById(organizationId);
    const existingSettings = readOrganizationSettings(organization.settings);
    const mergedSettings = {
      ...existingSettings,
      subscription: {
        ...readOrganizationSettings(existingSettings.subscription),
        ...input.subscription,
      },
    };

    await superAdminPrismaClient.organization.update({
      where: {
        id: organizationId,
      },
      data: {
        billingEmail: input.billingEmail,
        settings: mergedSettings as Prisma.InputJsonValue,
      },
    });

    const [brandingConfig, featureFlagsConfig] = await Promise.all([
      findAppConfig(organizationId, 'BRANDING'),
      findAppConfig(organizationId, 'FEATURE_FLAGS'),
    ]);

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

    return loadCurrentSettings(organizationId);
  },
};

import { Prisma, PrismaClient } from '@prisma/client';
import { getTenantContext } from '@/middleware/tenant.middleware';
import { NotFoundError } from '@/shared/domain/domain.error';

const TENANT_MODELS = new Set([
  'User',
  'Client',
  'Driver',
  'DriverDocument',
  'Vehicle',
  'Ride',
  'RideRating',
  'ChatMessage',
  'Payment',
  'Invoice',
  'CorporateAccount',
  'TariffZone',
  'AppConfig',
  'PricingRule',
  'PromoCode',
  'ShiftTemplate',
  'Shift',
  'DriverLocation',
  'AuditLog',
  'Notification',
  'PushSubscription',
  'ClientPushSubscription',
  'ReportExport',
  'OutboxEvent',
]);

type TenantAwareArgs = {
  create?: (args: Record<string, unknown>) => Promise<unknown>;
  findFirst?: (args: { where: Record<string, unknown> }) => Promise<unknown>;
  update?: (args: Record<string, unknown>) => Promise<unknown>;
};

const toDelegateKey = (model: string) => `${model.slice(0, 1).toLowerCase()}${model.slice(1)}`;

const getModelDelegate = (client: PrismaClient, model: string) =>
  (client as unknown as Record<string, TenantAwareArgs | undefined>)[toDelegateKey(model)];

const ensureRecord = (value: unknown) => ((value && typeof value === 'object' ? value : {}) as Record<string, unknown>);

const mergeTenantWhere = (where: unknown, organizationId: string) => ({
  ...ensureRecord(where),
  organizationId,
});

const injectOrganizationId = (data: unknown, organizationId: string) => ({
  ...ensureRecord(data),
  organizationId,
});

const assertScopedRecordExists = async (
  client: PrismaClient,
  model: string,
  where: Record<string, unknown>,
  organizationId: string
) => {
  const delegate = getModelDelegate(client, model);
  const existingRecord = await delegate?.findFirst?.({
    where: mergeTenantWhere(where, organizationId),
  });

  if (!existingRecord) {
    throw new NotFoundError('Resource not found in current organization.', 'TENANT_RESOURCE_NOT_FOUND');
  }
};

const performTenantScopedUpsert = async (
  client: PrismaClient,
  model: string,
  args: Record<string, unknown>,
  organizationId: string
) => {
  const delegate = getModelDelegate(client, model);

  if (!delegate?.findFirst || !delegate.create || !delegate.update) {
    throw new Error(`Tenant-scoped upsert is not supported for model ${model}.`);
  }

  const where = ensureRecord(args.where);
  const create = ensureRecord(args.create);
  const update = ensureRecord(args.update);
  const { where: _where, create: _create, update: _update, ...rest } = args;
  const currentTenantRecord = await delegate.findFirst({
    where: mergeTenantWhere(where, organizationId),
  });

  if (currentTenantRecord) {
    return delegate.update({
      ...rest,
      where,
      data: update,
    });
  }

  return delegate.create({
    ...rest,
    data: injectOrganizationId(create, organizationId),
  });
};

export const attachTenantIsolationMiddleware = (client: PrismaClient) => {
  client.$use(async (params, next) => {
    if (!params.model || !TENANT_MODELS.has(params.model)) {
      return next(params);
    }

    const tenantContext = getTenantContext();

    if (!tenantContext?.organizationId) {
      return next(params);
    }

    const organizationId = tenantContext.organizationId;
    const args = ensureRecord(params.args);

    switch (params.action) {
      case 'create': {
        params.args = {
          ...args,
          data: injectOrganizationId(args.data, organizationId),
        };
        return next(params);
      }
      case 'createMany': {
        const rawData = args.data;
        params.args = {
          ...args,
          data: Array.isArray(rawData)
            ? rawData.map((entry) => injectOrganizationId(entry, organizationId))
            : injectOrganizationId(rawData, organizationId),
        };
        return next(params);
      }
      case 'findUnique': {
        params.action = 'findFirst';
        params.args = {
          ...args,
          where: mergeTenantWhere(args.where, organizationId),
        };
        return next(params);
      }
      case 'findUniqueOrThrow': {
        params.action = 'findFirstOrThrow';
        params.args = {
          ...args,
          where: mergeTenantWhere(args.where, organizationId),
        };
        return next(params);
      }
      case 'findFirst':
      case 'findFirstOrThrow':
      case 'findMany':
      case 'count':
      case 'aggregate':
      case 'groupBy':
      case 'updateMany':
      case 'deleteMany': {
        params.args = {
          ...args,
          where: mergeTenantWhere(args.where, organizationId),
        };
        return next(params);
      }
      case 'update':
      case 'delete': {
        const where = ensureRecord(args.where);
        await assertScopedRecordExists(client, params.model, where, organizationId);
        return next(params);
      }
      case 'upsert': {
        return performTenantScopedUpsert(client, params.model, args, organizationId);
      }
      default:
        return next(params);
    }
  });
};

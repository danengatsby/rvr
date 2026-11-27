import { Prisma, PrismaClient } from '@prisma/client';
import { getRequestContext } from '@/shared/request-context';

const AUDITED_MODELS = new Set([
  'User',
  'Client',
  'Driver',
  'Ride',
  'Payment',
  'Invoice',
  'CorporateAccount',
  'AppConfig',
  'TariffZone',
  'PricingRule',
  'PromoCode',
  'ShiftTemplate',
  'Shift',
]);
const AUDITED_ACTIONS = new Set(['create', 'update', 'delete', 'upsert']);
const REDACTED_FIELDS = new Set([
  'passwordHash',
  'cnp',
  'cnpHash',
  'stripePaymentId',
  'stripeClientSecret',
]);

type PrismaDelegate = {
  findUnique?: (args: { where: Record<string, unknown> }) => Promise<unknown>;
};

const toDelegateKey = (model: string) => `${model.slice(0, 1).toLowerCase()}${model.slice(1)}`;

const getModelDelegate = (client: PrismaClient, model: string) =>
  (client as unknown as Record<string, PrismaDelegate | undefined>)[toDelegateKey(model)];

const redactAuditPayload = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(redactAuditPayload);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entryValue]) => [
        key,
        REDACTED_FIELDS.has(key) ? '[REDACTED]' : redactAuditPayload(entryValue),
      ])
    );
  }

  return value;
};

const toAuditJson = (value: unknown): Prisma.InputJsonValue | undefined => {
  if (value === null || value === undefined) {
    return undefined;
  }

  return redactAuditPayload(JSON.parse(JSON.stringify(value))) as Prisma.InputJsonValue;
};

const extractEntityId = (result: unknown, where?: Record<string, unknown>) => {
  if (result && typeof result === 'object' && 'id' in result && typeof result.id === 'string') {
    return result.id;
  }

  return typeof where?.id === 'string' ? where.id : undefined;
};

const readExistingRecord = async (client: PrismaClient, model: string, where?: Record<string, unknown>) => {
  if (!where) {
    return null;
  }

  const delegate = getModelDelegate(client, model);
  return delegate?.findUnique ? delegate.findUnique({ where }) : null;
};

export const attachAuditLogMiddleware = (client: PrismaClient) => {
  client.$use(async (params, next) => {
    if (!params.model || !AUDITED_MODELS.has(params.model) || !AUDITED_ACTIONS.has(params.action)) {
      return next(params);
    }

    const args = (params.args ?? {}) as { where?: Record<string, unknown> };
    const previousRecord =
      params.action === 'create' ? null : await readExistingRecord(client, params.model, args.where);
    const result = await next(params);
    const requestContext = getRequestContext();
    const action = params.action === 'upsert' ? (previousRecord ? 'UPDATE' : 'CREATE') : params.action.toUpperCase();
    const auditEntry: Prisma.AuditLogUncheckedCreateInput = {
      action,
      entityType: params.model,
      entityId: extractEntityId(result, args.where),
      userId: requestContext?.userId,
      organizationId: requestContext?.organizationId,
      ipAddress: requestContext?.ipAddress,
      userAgent: requestContext?.userAgent,
      oldData: toAuditJson(previousRecord),
      newData: action === 'DELETE' ? undefined : toAuditJson(result),
    };

    await client.auditLog.create({
      data: auditEntry,
    });

    return result;
  });
};

import type { PlanType } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { AsyncLocalStorage } from 'node:async_hooks';
import { isIP } from 'node:net';
import { env } from '@/config/env';
import { prismaBaseClient } from '@/prisma/client';
import { updateRequestContext } from '@/shared/request-context';

export type TenantContext = {
  organizationId: string;
  plan: PlanType;
  slug: string;
  timezone?: string;
};

type TenantRequestShape = Pick<Request, 'headers' | 'hostname' | 'method' | 'path'>;

const tenantStore = new AsyncLocalStorage<TenantContext | undefined>();
const BYPASSED_PATH_PREFIXES = ['/health', '/metrics', '/api/payments/webhook'];

const normalizeHost = (host: string) => host.trim().replace(/^\[(.*)\]$/, '$1').toLowerCase();

export const extractTenantSlugFromHost = (hostname: string) => {
  const normalizedHost = normalizeHost(hostname);

  if (!normalizedHost || normalizedHost === 'localhost' || isIP(normalizedHost) !== 0) {
    return null;
  }

  const parts = normalizedHost.split('.').filter(Boolean);

  if (parts.length >= 3) {
    return parts[0];
  }

  if (parts.length === 2 && parts[1] === 'localhost') {
    return parts[0];
  }

  return null;
};

export const shouldBypassTenantResolution = ({ method, path }: Pick<TenantRequestShape, 'method' | 'path'>) =>
  method === 'OPTIONS' || BYPASSED_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

export const resolveTenantSlugFromRequest = (request: TenantRequestShape) => {
  if (!env.FEATURE_MULTI_TENANT) {
    return env.DEFAULT_TENANT_SLUG;
  }

  const headerSlug =
    typeof request.headers['x-tenant-slug'] === 'string' ? request.headers['x-tenant-slug'].trim().toLowerCase() : '';

  if (headerSlug.length > 0) {
    return headerSlug;
  }

  const hostnameSlug = extractTenantSlugFromHost(request.hostname);

  return hostnameSlug ?? env.DEFAULT_TENANT_SLUG;
};

export const runWithTenantContext = <T>(context: TenantContext | undefined, callback: () => T) =>
  tenantStore.run(context, callback);

export const getTenantContext = () => tenantStore.getStore();

export const updateTenantContext = (partialContext: Partial<TenantContext>) => {
  const currentContext = tenantStore.getStore();

  if (!currentContext) {
    return;
  }

  Object.assign(currentContext, partialContext);
};

export const tenantMiddleware = (request: Request, response: Response, next: NextFunction) => {
  if (shouldBypassTenantResolution(request)) {
    runWithTenantContext(undefined, () => next());
    return;
  }

  void (async () => {
    const tenantSlug = resolveTenantSlugFromRequest(request);

    const organization = await prismaBaseClient.organization.findUnique({
      where: { slug: tenantSlug, isActive: true },
      select: {
        id: true,
        plan: true,
        slug: true,
        timezone: true,
      },
    });

    if (!organization) {
      response.status(404).json({ code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' });
      return;
    }

    const tenantContext: TenantContext = {
      organizationId: organization.id,
      plan: organization.plan,
      slug: organization.slug,
      timezone: organization.timezone,
    };

    request.tenant = tenantContext;

    runWithTenantContext(tenantContext, () => {
      updateRequestContext({
        organizationId: organization.id,
        organizationPlan: organization.plan,
        organizationSlug: organization.slug,
      });
      next();
    });
  })().catch(next);
};

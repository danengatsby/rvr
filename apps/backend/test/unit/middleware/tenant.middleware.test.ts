import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/prisma/client', () => ({
  prismaBaseClient: {
    organization: {
      findUnique: vi.fn(),
    },
  },
}));

const ORIGINAL_ENV = {
  FEATURE_MULTI_TENANT: process.env.FEATURE_MULTI_TENANT,
  DEFAULT_TENANT_SLUG: process.env.DEFAULT_TENANT_SLUG,
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET,
  SENSITIVE_DATA_KEY: process.env.SENSITIVE_DATA_KEY,
};

const restoreEnv = () => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
      continue;
    }

    process.env[key] = value;
  }
};

const loadTenantModule = async (overrides: Record<string, string | undefined>) => {
  restoreEnv();

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete process.env[key];
      continue;
    }

    process.env[key] = value;
  }

  vi.resetModules();

  return import('@/middleware/tenant.middleware');
};

describe('tenant middleware helpers', () => {
  afterEach(() => {
    restoreEnv();
    vi.resetModules();
  });

  it('extracts the tenant slug from public subdomains and ignores localhost or raw IP hosts', async () => {
    const { extractTenantSlugFromHost } = await loadTenantModule({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/taxi_db',
      JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      SENSITIVE_DATA_KEY: 'test-sensitive-data-key-with-at-least-32-characters',
    });

    expect(extractTenantSlugFromHost('acme.taxi-app.ro')).toBe('acme');
    expect(extractTenantSlugFromHost('acme.localhost')).toBe('acme');
    expect(extractTenantSlugFromHost('localhost')).toBeNull();
    expect(extractTenantSlugFromHost('89.116.27.187')).toBeNull();
  });

  it('bypasses tenant resolution for health checks, webhook calls, and OPTIONS requests', async () => {
    const { shouldBypassTenantResolution } = await loadTenantModule({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/taxi_db',
      JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      SENSITIVE_DATA_KEY: 'test-sensitive-data-key-with-at-least-32-characters',
    });

    expect(shouldBypassTenantResolution({ method: 'GET', path: '/health/ready' })).toBe(true);
    expect(shouldBypassTenantResolution({ method: 'POST', path: '/api/payments/webhook' })).toBe(true);
    expect(shouldBypassTenantResolution({ method: 'OPTIONS', path: '/api/drivers' })).toBe(true);
    expect(shouldBypassTenantResolution({ method: 'GET', path: '/api/drivers' })).toBe(false);
  });

  it('resolves the tenant from header, then host, then default slug when multi-tenant is enabled', async () => {
    const { resolveTenantSlugFromRequest } = await loadTenantModule({
      NODE_ENV: 'test',
      FEATURE_MULTI_TENANT: 'true',
      DEFAULT_TENANT_SLUG: 'default-org',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/taxi_db',
      JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      SENSITIVE_DATA_KEY: 'test-sensitive-data-key-with-at-least-32-characters',
    });

    expect(
      resolveTenantSlugFromRequest({
        headers: { 'x-tenant-slug': 'header-org' },
        hostname: 'acme.taxi-app.ro',
        method: 'GET',
        path: '/api/rides',
      } as never)
    ).toBe('header-org');

    expect(
      resolveTenantSlugFromRequest({
        headers: {},
        hostname: 'acme.taxi-app.ro',
        method: 'GET',
        path: '/api/rides',
      } as never)
    ).toBe('acme');

    expect(
      resolveTenantSlugFromRequest({
        headers: {},
        hostname: '89.116.27.187',
        method: 'GET',
        path: '/api/rides',
      } as never)
    ).toBe('default-org');
  });

  it('sticks to the default tenant when the multi-tenant feature flag is disabled', async () => {
    const { resolveTenantSlugFromRequest } = await loadTenantModule({
      NODE_ENV: 'test',
      FEATURE_MULTI_TENANT: 'false',
      DEFAULT_TENANT_SLUG: 'default-org',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/taxi_db',
      JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      SENSITIVE_DATA_KEY: 'test-sensitive-data-key-with-at-least-32-characters',
    });

    expect(
      resolveTenantSlugFromRequest({
        headers: { 'x-tenant-slug': 'ignored-org' },
        hostname: 'acme.taxi-app.ro',
        method: 'GET',
        path: '/api/rides',
      } as never)
    ).toBe('default-org');
  });

  it('resolves the reserved super-admin slug as an organization instead of bypassing tenant context', async () => {
    const { tenantMiddleware } = await loadTenantModule({
      NODE_ENV: 'test',
      FEATURE_MULTI_TENANT: 'true',
      DEFAULT_TENANT_SLUG: 'default-org',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/taxi_db',
      JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      SENSITIVE_DATA_KEY: 'test-sensitive-data-key-with-at-least-32-characters',
    });
    const { prismaBaseClient } = await import('@/prisma/client');
    const findOrganization = vi.mocked(prismaBaseClient.organization.findUnique);
    findOrganization.mockResolvedValue(null as never);

    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const next = vi.fn();

    tenantMiddleware(
      {
        headers: { 'x-tenant-slug': 'super-admin' },
        hostname: 'localhost',
        method: 'GET',
        path: '/api/drivers',
      } as never,
      response as never,
      next
    );

    await vi.waitFor(() => expect(findOrganization).toHaveBeenCalled());

    expect(findOrganization).toHaveBeenCalledWith({
      where: { slug: 'super-admin', isActive: true },
      select: { id: true, plan: true, slug: true, timezone: true },
    });
    expect(response.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });
});

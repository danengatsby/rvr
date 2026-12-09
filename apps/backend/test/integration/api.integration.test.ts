import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import Stripe from 'stripe';
import jwt from 'jsonwebtoken';
import request, { type SuperTest, type Test } from 'supertest';
import { Client } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const backendRoot = resolve(__dirname, '../..');
const seededOrganizationId = '00000000-0000-0000-0000-000000000010';
const seededSuperAdminUserId = '00000000-0000-0000-0000-000000000000';
const seededRideId = '30000000-0000-0000-0000-000000000001';
const seededAdminUserId = '00000000-0000-0000-0000-000000000001';
const seededDispatcherUserId = '00000000-0000-0000-0000-000000000002';
const seededDriverId = '20000000-0000-0000-0000-000000000001';
const seededDriver3Id = '20000000-0000-0000-0000-000000000003';
const seededDriverUserId = '00000000-0000-0000-0000-000000000003';
const seededDriver4Id = '20000000-0000-0000-0000-000000000004';
const pngFileBuffer = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
const jpegFileBuffer = Buffer.from('ffd8ffe000104a46494600010100000100010000', 'hex');
const pdfFileBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF', 'utf8');
const svgPayloadBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8');

describe('backend integration', () => {
  let postgresContainer: Awaited<ReturnType<GenericContainer['start']>>;
  let redisContainer: Awaited<ReturnType<GenericContainer['start']>>;
  let app: Awaited<ReturnType<typeof loadApp>>;
  let api: SuperTest<Test>;
  let redisClient: Awaited<ReturnType<typeof loadRedis>>;
  let prismaClient: Awaited<ReturnType<typeof loadPrisma>>;
  let outboxWorker: Awaited<ReturnType<typeof loadOutboxWorker>>;
  let rideOfferWorker: Awaited<ReturnType<typeof loadRideOfferWorker>>;
  let reportWorker: Awaited<ReturnType<typeof loadReportWorker>>;

  beforeAll(async () => {
    let step = 'start';

    try {
      step = 'start-postgres-container';
      postgresContainer = await new GenericContainer('postgres:15-alpine')
        .withEnvironment({
          POSTGRES_DB: 'taxi_integration',
          POSTGRES_USER: 'postgres',
          POSTGRES_PASSWORD: 'postgres',
        })
        .withExposedPorts(5432)
        .withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections'))
        .start();

      step = 'start-redis-container';
      redisContainer = await new GenericContainer('redis:7-alpine')
        .withCommand(['redis-server', '--appendonly', 'yes'])
        .withExposedPorts(6379)
        .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
        .start();

      step = 'set-env';
      process.env.NODE_ENV = 'test';
      process.env.DATABASE_URL = `postgresql://postgres:postgres@${postgresContainer.getHost()}:${postgresContainer.getMappedPort(
        5432
      )}/taxi_integration`;
      process.env.REDIS_URL = `redis://${redisContainer.getHost()}:${redisContainer.getMappedPort(6379)}`;
      process.env.JWT_SECRET = 'integration-test-secret-value-with-at-least-64-characters-0001xy';
      process.env.JWT_EXPIRES_IN = '15m';
      process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
      process.env.CLIENT_OTP_VERIFY_MAX_ATTEMPTS = '3';
      process.env.CLIENT_OTP_VERIFY_BLOCK_SECONDS = '120';
      process.env.SENSITIVE_DATA_KEY = 'integration-sensitive-data-key-value-at-least-32-chars';
      process.env.PORT = '3000';
      process.env.CORS_ORIGIN = 'http://localhost:5173';
      process.env.STRIPE_SECRET_KEY = 'sk_test_51QtaxiIntegrationSecret0000000000000000000000000';
      process.env.STRIPE_WEBHOOK_SECRET = 'whsec_integration_test_secret';
      process.env.STRIPE_SAAS_PRICE_CATALOG = JSON.stringify({
        ENTERPRISE: {
          ANNUAL: {
            basePriceId: 'price_enterprise_annual_base',
            seatPriceId: 'price_enterprise_annual_seat',
          },
        },
        PRO: {
          MONTHLY: {
            basePriceId: 'price_pro_monthly_base',
            seatPriceId: 'price_pro_monthly_seat',
          },
        },
      });
      process.env.STORAGE_DRIVER = 'local';
      process.env.SEED_ADMIN_PASSWORD = 'admin12345';
      process.env.SEED_SUPER_ADMIN_PASSWORD = 'admin12345';
      process.env.SEED_DISPATCHER_PASSWORD = 'admin12345';
      process.env.SEED_DRIVER_PASSWORD = 'admin12345';
      process.env.FEATURE_MULTI_TENANT = 'true';
      process.env.DEFAULT_TENANT_SLUG = 'default';
      process.env.OUTBOX_POLL_INTERVAL_MS = '25';
      process.env.OUTBOX_CLAIM_TTL_MS = '500';
      process.env.OUTBOX_RETRY_BASE_DELAY_MS = '50';
      process.env.OUTBOX_RETRY_MAX_DELAY_MS = '250';
      process.env.DRIVER_RIDE_OFFER_TIMEOUT_MS = '150';
      process.env.DRIVER_RIDE_OFFER_STATE_TTL_SECONDS = '3600';
      process.env.WEB_PUSH_SUBJECT = 'mailto:integration@taxi.local';
      process.env.WEB_PUSH_VAPID_PUBLIC_KEY =
        'BDTUBnXLWhJp4D0_UPVIfYBGgf8Mx9LVNObXRgwYbwU4VtzVkl6_sGzkRHOSY6k4c2Rrj_UukOh6UTpNGgjQO_E';
      process.env.WEB_PUSH_VAPID_PRIVATE_KEY = '9eUVM4My6rh_WHIMKkR-j2IxCHhpZgVjzZW6B9M5WSk';

      step = 'enable-pgcrypto';
      await ensurePostgresReady(process.env.DATABASE_URL!);

      step = 'prisma-db-push';
      await execFileAsync(
        'npx',
        ['prisma', 'db', 'push', '--skip-generate'],
        {
          cwd: backendRoot,
          env: process.env,
        }
      );

      step = 'seed-database';
      await loadSeed();

      step = 'bootstrap-app';
      app = await loadApp();
      api = request(app);

      step = 'start-outbox-worker';
      outboxWorker = await loadOutboxWorker();

      step = 'start-ride-offer-worker';
      rideOfferWorker = await loadRideOfferWorker();

      step = 'start-report-worker';
      reportWorker = await loadReportWorker();

      step = 'connect-redis';
      redisClient = await loadRedis();

      step = 'connect-prisma';
      prismaClient = await loadPrisma();
    } catch (error) {
      console.error('Integration setup failed at step:', step);
      throw error;
    }
  });

  afterAll(async () => {
    if (reportWorker) {
      await reportWorker.stop();
    }

    if (outboxWorker) {
      await outboxWorker.stop();
    }

    if (rideOfferWorker) {
      await rideOfferWorker.stop();
    }

    if (redisClient) {
      await redisClient.quit();
    }

    if (prismaClient) {
      await prismaClient.$disconnect();
    }

    if (redisContainer) {
      await redisContainer.stop();
    }

    if (postgresContainer) {
      await postgresContainer.stop();
    }
  });

  it('reports readiness against real PostgreSQL and Redis', async () => {
    const response = await api.get('/health/ready').expect(200);

    expect(response.body.data.status).toBe('ready');
    expect(response.body.data.databaseLatencyMs).toBeTypeOf('number');
    expect(response.body.data.redisLatencyMs).toBeTypeOf('number');
  });

  it('exposes Prometheus metrics for operational monitoring', async () => {
    const response = await api.get('/metrics').expect(200);

    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('taxi_http_requests_total');
    expect(response.text).toContain('taxi_bull_queue_depth');
    expect(response.text).toContain('taxi_websocket_connections');
    expect(response.text).toContain('taxi_outbox_pending_events');
  });

  it('authenticates, rotates refresh tokens and revokes them via Redis', async () => {
    const agent = request.agent(app);

    const loginResponse = await agent.post('/api/auth/login').send({
      email: 'admin@taxi.local',
      password: 'admin12345',
    }).expect(200);
    const initialRefreshCookie = getCookieHeader(loginResponse, 'refresh_token');

    expect(loginResponse.body.data.user.email).toBe('admin@taxi.local');
    expect(loginResponse.body.data.accessToken).toEqual(expect.any(String));
    expect(initialRefreshCookie).toEqual(expect.stringContaining('refresh_token='));

    const refreshKeysAfterLogin = await redisClient.keys('auth:refresh-token:*');
    expect(refreshKeysAfterLogin).toHaveLength(1);

    const refreshResponse = await agent.post('/api/auth/refresh').expect(200);
    const rotatedRefreshCookie = getCookieHeader(refreshResponse, 'refresh_token');

    expect(refreshResponse.body.data.accessToken).toEqual(expect.any(String));
    expect(rotatedRefreshCookie).toEqual(expect.stringContaining('refresh_token='));
    expect(rotatedRefreshCookie).not.toBe(initialRefreshCookie);

    const refreshKeysAfterRotation = await redisClient.keys('auth:refresh-token:*');
    expect(refreshKeysAfterRotation).toHaveLength(1);

    const reusedRefreshResponse = await api
      .post('/api/auth/refresh')
      .set('Cookie', initialRefreshCookie!)
      .expect(401);
    expect(reusedRefreshResponse.body.code).toBe('REFRESH_TOKEN_INVALID');

    await agent.post('/api/auth/refresh').expect(200);

    await agent.post('/api/auth/logout').expect(200);

    const refreshKeysAfterLogout = await redisClient.keys('auth:refresh-token:*');
    expect(refreshKeysAfterLogout).toHaveLength(0);

    const unauthorizedRefresh = await agent.post('/api/auth/refresh').expect(401);
    expect(unauthorizedRefresh.body.code).toBe('REFRESH_TOKEN_MISSING');
  });

  it('revokes all refresh sessions when the password changes', async () => {
    const agent = request.agent(app);

    const loginResponse = await agent.post('/api/auth/login').send({
      email: 'alina@taxi.local',
      password: 'admin12345',
    }).expect(200);
    const initialRefreshCookie = getCookieHeader(loginResponse, 'refresh_token');

    await agent
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${loginResponse.body.data.accessToken as string}`)
      .send({
        currentPassword: 'admin12345',
        password: 'alina-new-password-2026',
      })
      .expect(200);

    const refreshKeys = await redisClient.keys('auth:refresh-token:*');
    expect(refreshKeys).toHaveLength(0);

    const missingCookieRefreshResponse = await agent.post('/api/auth/refresh').expect(401);
    expect(missingCookieRefreshResponse.body.code).toBe('REFRESH_TOKEN_MISSING');

    const revokedCookieRefreshResponse = await api
      .post('/api/auth/refresh')
      .set('Cookie', initialRefreshCookie!)
      .expect(401);
    expect(revokedCookieRefreshResponse.body.code).toBe('REFRESH_TOKEN_INVALID');

    await api.post('/api/auth/login').send({
      email: 'alina@taxi.local',
      password: 'admin12345',
    }).expect(401);

    await api.post('/api/auth/login').send({
      email: 'alina@taxi.local',
      password: 'alina-new-password-2026',
    }).expect(200);
  });

  it('serves protected fleet, drivers and reports endpoints from seeded data', async () => {
    const accessToken = await loginAsAdmin(api);

    const [vehiclesResponse, driverStatsResponse, reportsResponse] = await Promise.all([
      api.get('/api/vehicles').set('Authorization', `Bearer ${accessToken}`).expect(200),
      api
        .get('/api/drivers/20000000-0000-0000-0000-000000000001/stats')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200),
      api.get('/api/reports/overview').set('Authorization', `Bearer ${accessToken}`).expect(200),
    ]);

    expect(vehiclesResponse.body.data.total).toBeGreaterThanOrEqual(3);
    expect(vehiclesResponse.body.data.items[0]).toHaveProperty('plateNumber');

    expect(driverStatsResponse.body.data.totalRides).toBeGreaterThan(0);
    expect(driverStatsResponse.body.data.ratingAvg).toBeGreaterThan(0);

    expect(reportsResponse.body.data.revenueByZone).toBeInstanceOf(Array);
    expect(reportsResponse.body.data.fleetUtilization).toBeInstanceOf(Array);
    expect(reportsResponse.body.data.driverPerformance).toBeInstanceOf(Array);
  });

  it('generates a PDF driver profile sheet for the selected driver', async () => {
    const accessToken = await loginAsAdmin(api);

    const response = await api
      .get(`/api/drivers/${seededDriverId}/report/pdf`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('attachment; filename="fisa-sofer-');
    expect(Buffer.isBuffer(response.body)).toBe(true);
    expect((response.body as Buffer).byteLength).toBeGreaterThan(500);
  });

  it('blocks tenant bypass attempts and authenticated users without an organization', async () => {
    const adminAccessToken = await loginAsAdmin(api);

    await api
      .get('/api/drivers')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('x-tenant-slug', 'super-admin')
      .expect(404);

    const tokenWithoutOrganization = jwt.sign(
      {
        id: 'user-without-organization',
        email: 'orphan@tenant.local',
        role: 'ADMIN',
      },
      process.env.JWT_SECRET!
    );

    await api
      .get('/api/drivers')
      .set('Authorization', `Bearer ${tokenWithoutOrganization}`)
      .expect(403);
  });

  it('exposes cross-tenant organization and super-admin endpoints', async () => {
    const accessToken = await loginAsSuperAdmin(api);
    const uniqueSuffix = Date.now().toString().slice(-6);
    const organizationSlug = `org-${uniqueSuffix}`;

    const listResponse = await api.get('/api/organizations').set('Authorization', `Bearer ${accessToken}`).expect(200);

    expect(Array.isArray(listResponse.body.data)).toBe(true);
    expect(listResponse.body.data.some((organization: { id: string }) => organization.id === seededOrganizationId)).toBe(true);

    const createResponse = await api
      .post('/api/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Organization ${uniqueSuffix}`,
        slug: organizationSlug,
        plan: 'BASIC',
        billingEmail: `billing+${uniqueSuffix}@tenant.local`,
      })
      .expect(201);

    const organizationId = createResponse.body.data.id as string;

    expect(createResponse.body.data.slug).toBe(organizationSlug);
    expect(createResponse.body.data.plan).toBe('BASIC');
    expect(createResponse.body.data.isActive).toBe(true);

    const appConfigs = await prismaClient.appConfig.findMany({
      where: {
        organizationId,
      },
      orderBy: {
        key: 'asc',
      },
    });

    expect(appConfigs.map((entry) => entry.key)).toEqual(['BRANDING', 'FEATURE_FLAGS']);

    const detailResponse = await api
      .get(`/api/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(detailResponse.body.data.id).toBe(organizationId);
    expect(detailResponse.body.data.deletedAt).toBeUndefined();

    const updateResponse = await api
      .put(`/api/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: `Updated ${uniqueSuffix}`,
        slug: `${organizationSlug}-v2`,
        plan: 'ENTERPRISE',
        billingEmail: `finance+${uniqueSuffix}@tenant.local`,
      })
      .expect(200);

    expect(updateResponse.body.data.name).toBe(`Updated ${uniqueSuffix}`);
    expect(updateResponse.body.data.slug).toBe(`${organizationSlug}-v2`);
    expect(updateResponse.body.data.plan).toBe('ENTERPRISE');

    const statsResponse = await api
      .get(`/api/organizations/${organizationId}/stats`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(statsResponse.body.data.organizationId).toBe(organizationId);
    expect(statsResponse.body.data.totalUsers).toBe(0);
    expect(statsResponse.body.data.totalDrivers).toBe(0);
    expect(statsResponse.body.data.totalRides).toBe(0);

    const suspendResponse = await api
      .post(`/api/organizations/${organizationId}/suspend`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(suspendResponse.body.data.isActive).toBe(false);
    expect(suspendResponse.body.data.suspendedAt).toEqual(expect.any(String));

    const archiveResponse = await api
      .delete(`/api/organizations/${organizationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(archiveResponse.body.data.deletedAt).toEqual(expect.any(String));

    const billingResponse = await api
      .get('/api/super-admin/billing')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(Array.isArray(billingResponse.body.data)).toBe(true);
    expect(
      billingResponse.body.data.some(
        (entry: { organizationId: string; organizationSlug: string }) =>
          entry.organizationId === organizationId && entry.organizationSlug === `${organizationSlug}-v2`
      )
    ).toBe(true);

    const healthResponse = await api
      .get('/api/super-admin/system-health')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(healthResponse.body.data.status).toEqual(expect.any(String));
    expect(healthResponse.body.data.organizationCount).toBeGreaterThanOrEqual(2);
    expect(healthResponse.body.data.totalUsers).toBeGreaterThanOrEqual(1);

    const auditLogs = await prismaClient.auditLog.findMany({
      where: {
        userId: seededSuperAdminUserId,
        entityId: organizationId,
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        action: true,
      },
    });

    expect(auditLogs.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'ORGANIZATION_CREATED',
        'ORGANIZATION_UPDATED',
        'ORGANIZATION_SUSPENDED',
        'ORGANIZATION_ARCHIVED',
      ])
    );
  });

  it('supports self-service tenant signup, tenant settings management and commercial SaaS overview', async () => {
    const superAdminAccessToken = await loginAsSuperAdmin(api);
    const tenantAgent = request.agent(app);
    const uniqueSuffix = Date.now().toString().slice(-6);
    const organizationSlug = `self-serve-${uniqueSuffix}`;
    const adminEmail = `owner+${uniqueSuffix}@tenant.local`;

    const registrationResponse = await tenantAgent
      .post('/api/auth/register-organization')
      .send({
        organizationName: `Self Service ${uniqueSuffix}`,
        organizationSlug,
        adminEmail,
        billingEmail: `billing+${uniqueSuffix}@tenant.local`,
        password: 'tenantPass123',
        plan: 'PRO',
      })
      .expect(201);

    const tenantAccessToken = registrationResponse.body.data.accessToken as string;
    const organizationId = registrationResponse.body.data.user.organizationId as string;

    expect(registrationResponse.body.data.user.role).toBe('ORG_ADMIN');
    expect(registrationResponse.body.data.user.organizationSlug).toBe(organizationSlug);

    const currentSettingsResponse = await tenantAgent
      .get('/api/tenant/settings')
      .set('Authorization', `Bearer ${tenantAccessToken}`)
      .set('x-tenant-slug', organizationSlug)
      .expect(200);

    expect(currentSettingsResponse.body.data.organization.slug).toBe(organizationSlug);
    expect(currentSettingsResponse.body.data.branding.displayName).toBe(`Self Service ${uniqueSuffix}`);
    expect(currentSettingsResponse.body.data.featureFlags.selfServiceSignup).toBe(true);
    expect(currentSettingsResponse.body.data.subscription.status).toBe('TRIAL');

    const updatedSettingsResponse = await tenantAgent
      .put('/api/tenant/settings')
      .set('Authorization', `Bearer ${tenantAccessToken}`)
      .set('x-tenant-slug', organizationSlug)
      .send({
        branding: {
          displayName: `Tenant ${uniqueSuffix}`,
          mark: 'TS',
          primaryColor: '#0f4c81',
          accentColor: '#f97316',
          supportEmail: `support+${uniqueSuffix}@tenant.local`,
          publicHost: `${organizationSlug}.taxi.local`,
        },
        featureFlags: {
          multiTenant: true,
          clientApp: true,
          smartbill: false,
          corporateBilling: true,
          reports: true,
          promoCodes: false,
          selfServiceSignup: true,
        },
        billingEmail: `finance+${uniqueSuffix}@tenant.local`,
        subscription: {
          billingCycle: 'ANNUAL',
          autoRenew: false,
        },
      })
      .expect(200);

    expect(updatedSettingsResponse.body.data.branding.displayName).toBe(`Tenant ${uniqueSuffix}`);
    expect(updatedSettingsResponse.body.data.branding.mark).toBe('TS');
    expect(updatedSettingsResponse.body.data.featureFlags.promoCodes).toBe(false);
    expect(updatedSettingsResponse.body.data.subscription.billingCycle).toBe('ANNUAL');
    expect(updatedSettingsResponse.body.data.subscription.autoRenew).toBe(false);
    expect(updatedSettingsResponse.body.data.organization.billingEmail).toBe(`finance+${uniqueSuffix}@tenant.local`);

    await tenantAgent
      .post('/api/auth/refresh')
      .set('x-tenant-slug', organizationSlug)
      .expect(200);

    const loginResponse = await api
      .post('/api/auth/login')
      .set('x-tenant-slug', organizationSlug)
      .send({
        email: adminEmail,
        password: 'tenantPass123',
        organizationSlug,
      })
      .expect(200);

    expect(loginResponse.body.data.user.organizationSlug).toBe(organizationSlug);

    await api
      .get('/api/tenant/settings')
      .set('Authorization', `Bearer ${tenantAccessToken}`)
      .set('x-tenant-slug', 'default')
      .expect(403);

    const commercialOverviewResponse = await api
      .get('/api/super-admin/commercial-overview')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(commercialOverviewResponse.body.data.summary.organizationCount).toBeGreaterThanOrEqual(2);
    expect(
      commercialOverviewResponse.body.data.organizations.some(
        (entry: {
          organizationId: string;
          organizationSlug: string;
          subscriptionStatus: string;
          billingCycle: string;
        }) =>
          entry.organizationId === organizationId &&
          entry.organizationSlug === organizationSlug &&
          entry.subscriptionStatus === 'TRIAL' &&
          entry.billingCycle === 'ANNUAL'
      )
    ).toBe(true);

    const commercialProfileResponse = await api
      .get(`/api/super-admin/organizations/${organizationId}/commercial-profile`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(commercialProfileResponse.body.data.organization.slug).toBe(organizationSlug);
    expect(commercialProfileResponse.body.data.subscription.status).toBe('TRIAL');

    const updatedCommercialProfileResponse = await api
      .put(`/api/super-admin/organizations/${organizationId}/commercial-profile`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        plan: 'ENTERPRISE',
        isActive: true,
        billingEmail: `enterprise+${uniqueSuffix}@tenant.local`,
        branding: {
          displayName: `Tenant ${uniqueSuffix} Premium`,
          mark: 'TP',
          primaryColor: '#7c3aed',
          accentColor: '#f59e0b',
          supportEmail: `vip+${uniqueSuffix}@tenant.local`,
          publicHost: `${organizationSlug}.enterprise.local`,
        },
        featureFlags: {
          multiTenant: true,
          clientApp: true,
          smartbill: true,
          corporateBilling: true,
          reports: true,
          promoCodes: true,
          selfServiceSignup: true,
        },
        subscription: {
          status: 'ACTIVE',
          billingCycle: 'ANNUAL',
          seatCount: 12,
          autoRenew: true,
          renewsAt: '2027-04-01T00:00:00.000Z',
          trialEndsAt: '2026-04-01T00:00:00.000Z',
        },
      })
      .expect(200);

    expect(updatedCommercialProfileResponse.body.data.organization.plan).toBe('ENTERPRISE');
    expect(updatedCommercialProfileResponse.body.data.subscription.status).toBe('ACTIVE');
    expect(updatedCommercialProfileResponse.body.data.subscription.seatCount).toBe(12);
    expect(updatedCommercialProfileResponse.body.data.subscription.monthlyBasePrice).toBe(899);
    expect(updatedCommercialProfileResponse.body.data.subscription.monthlySeatPrice).toBe(49);
    expect(updatedCommercialProfileResponse.body.data.subscription.estimatedMonthlyTotal).toBe(1487);
    expect(updatedCommercialProfileResponse.body.data.featureFlags.smartbill).toBe(true);

    const preStripePreviewResponse = await api
      .post(`/api/super-admin/organizations/${organizationId}/subscription/preview`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        plan: 'ENTERPRISE',
        billingCycle: 'ANNUAL',
        seatCount: 12,
        autoRenew: true,
        stripeProrationBehavior: 'create_prorations',
      })
      .expect(200);

    expect(preStripePreviewResponse.body.data.executionPath).toBe('MANUAL');
    expect(preStripePreviewResponse.body.data.desiredCatalogSupported).toBe(true);
    expect(preStripePreviewResponse.body.data.monthlyRecurringRevenueDelta).toBe(0);

    const commercialOverviewAfterUpdateResponse = await api
      .get('/api/super-admin/commercial-overview')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(
      commercialOverviewAfterUpdateResponse.body.data.organizations.some(
        (entry: {
          organizationId: string;
          plan: string;
          subscriptionStatus: string;
          seatCount: number;
          monthlyRecurringRevenue: number;
        }) =>
          entry.organizationId === organizationId &&
          entry.plan === 'ENTERPRISE' &&
          entry.subscriptionStatus === 'ACTIVE' &&
          entry.seatCount === 12 &&
          entry.monthlyRecurringRevenue > 0
      )
    ).toBe(true);

    const [organization, brandingConfig, featureFlagsConfig, createdUser] = await Promise.all([
      prismaClient.organization.findUnique({
        where: {
          id: organizationId,
        },
      }),
      prismaClient.appConfig.findFirst({
        where: {
          organizationId,
          key: 'BRANDING',
        },
      }),
      prismaClient.appConfig.findFirst({
        where: {
          organizationId,
          key: 'FEATURE_FLAGS',
        },
      }),
      prismaClient.user.findUnique({
        where: {
          email: adminEmail,
        },
      }),
    ]);

    expect(organization?.plan).toBe('ENTERPRISE');
    expect(organization?.billingEmail).toBe(`enterprise+${uniqueSuffix}@tenant.local`);
    expect(
      (organization?.settings as { subscription?: { billingCycle?: string; autoRenew?: boolean; status?: string; seatCount?: number } })
        ?.subscription?.billingCycle
    ).toBe('ANNUAL');
    expect(
      (organization?.settings as { subscription?: { billingCycle?: string; autoRenew?: boolean; status?: string; seatCount?: number } })
        ?.subscription?.autoRenew
    ).toBe(true);
    expect(
      (organization?.settings as { subscription?: { billingCycle?: string; autoRenew?: boolean; status?: string; seatCount?: number } })
        ?.subscription?.status
    ).toBe('ACTIVE');
    expect(
      (organization?.settings as { subscription?: { billingCycle?: string; autoRenew?: boolean; status?: string; seatCount?: number } })
        ?.subscription?.seatCount
    ).toBe(12);
    expect((brandingConfig?.value as { displayName?: string; mark?: string }).displayName).toBe(`Tenant ${uniqueSuffix} Premium`);
    expect((brandingConfig?.value as { displayName?: string; mark?: string }).mark).toBe('TP');
    expect((featureFlagsConfig?.value as { promoCodes?: boolean; smartbill?: boolean }).promoCodes).toBe(true);
    expect((featureFlagsConfig?.value as { promoCodes?: boolean; smartbill?: boolean }).smartbill).toBe(true);
    expect(createdUser?.organizationId).toBe(organizationId);

    const { paymentsServiceTesting } = await import('@/modules/payments/payments.service');
    const stripePriceCatalog = {
      ENTERPRISE: {
        ANNUAL: {
          basePriceId: 'price_enterprise_annual_base',
          seatPriceId: 'price_enterprise_annual_seat',
        },
      },
      PRO: {
        MONTHLY: {
          basePriceId: 'price_pro_monthly_base',
          seatPriceId: 'price_pro_monthly_seat',
        },
      },
    } as const;
    const managedStripeSubscriptionState = {
      plan: 'ENTERPRISE' as 'ENTERPRISE' | 'PRO',
      billingCycle: 'ANNUAL' as 'ANNUAL' | 'MONTHLY',
      seatCount: 12,
      status: 'active' as 'active' | 'canceled',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: 1_800_000_000,
    };
    let lastCheckoutSessionPayload: Record<string, unknown> | null = null;
    let lastStripeCustomerUpdatePayload: Record<string, unknown> | null = null;
    let lastStripeSubscriptionUpdatePayload: Record<string, unknown> | null = null;

    const buildManagedStripeSubscription = (subscriptionId: string) => ({
      id: subscriptionId,
      status: managedStripeSubscriptionState.status,
      customer: 'cus_saas_subscription_1',
      cancel_at_period_end: managedStripeSubscriptionState.cancelAtPeriodEnd,
      trial_end: null,
      metadata: {
        organizationId,
        plan: managedStripeSubscriptionState.plan,
        seatCount: String(managedStripeSubscriptionState.seatCount),
        billingCycle: managedStripeSubscriptionState.billingCycle,
      },
      items: {
        data: [
          {
            id: 'si_saas_base',
            current_period_end: managedStripeSubscriptionState.currentPeriodEnd,
            price: {
              id:
                stripePriceCatalog[managedStripeSubscriptionState.plan][managedStripeSubscriptionState.billingCycle]
                  .basePriceId,
              recurring: {
                interval: managedStripeSubscriptionState.billingCycle === 'ANNUAL' ? 'year' : 'month',
              },
            },
          },
          {
            id: 'si_saas_seat',
            current_period_end: managedStripeSubscriptionState.currentPeriodEnd,
            price: {
              id:
                stripePriceCatalog[managedStripeSubscriptionState.plan][managedStripeSubscriptionState.billingCycle]
                  .seatPriceId,
              recurring: {
                interval: managedStripeSubscriptionState.billingCycle === 'ANNUAL' ? 'year' : 'month',
              },
            },
          },
        ],
      },
    });

    paymentsServiceTesting.setStripeClient({
      customers: {
        create: async () => ({
          id: 'cus_saas_subscription_1',
        }),
        update: async (_customerId: string, payload: Record<string, unknown>) => {
          lastStripeCustomerUpdatePayload = payload;
          return {
            id: 'cus_saas_subscription_1',
            email: payload.email,
          };
        },
      },
      checkout: {
        sessions: {
          create: async (payload: Record<string, unknown>) => {
            lastCheckoutSessionPayload = payload;
            return {
              id: 'cs_saas_subscription_1',
              url: 'https://checkout.stripe.local/cs_saas_subscription_1',
            };
          },
          retrieve: async (sessionId: string) => ({
            id: 'cs_saas_subscription_1',
            mode: 'subscription',
            customer: 'cus_saas_subscription_1',
            subscription: 'sub_saas_subscription_1',
            metadata: {
              organizationId,
            },
            customer_details: {
              email: `stripe-billing+${uniqueSuffix}@tenant.local`,
            },
          }),
        },
      },
      billingPortal: {
        sessions: {
          create: async () => ({
            url: 'https://billing.stripe.local/portal-session-1',
          }),
        },
      },
      subscriptions: {
        retrieve: async (subscriptionId: string) => buildManagedStripeSubscription(subscriptionId),
        update: async (subscriptionId: string, payload: Record<string, unknown>) => {
          lastStripeSubscriptionUpdatePayload = payload;
          managedStripeSubscriptionState.plan =
            ((payload.metadata as { plan?: 'ENTERPRISE' | 'PRO' } | undefined)?.plan ??
              managedStripeSubscriptionState.plan);
          managedStripeSubscriptionState.billingCycle =
            ((payload.metadata as { billingCycle?: 'ANNUAL' | 'MONTHLY' } | undefined)?.billingCycle ??
              managedStripeSubscriptionState.billingCycle);
          managedStripeSubscriptionState.seatCount = Number(
            (payload.metadata as { seatCount?: string } | undefined)?.seatCount ?? managedStripeSubscriptionState.seatCount
          );
          managedStripeSubscriptionState.cancelAtPeriodEnd = Boolean(payload.cancel_at_period_end);
          return buildManagedStripeSubscription(subscriptionId);
        },
      },
      webhooks: {
        constructEvent: (rawBody: Buffer) => JSON.parse(rawBody.toString()),
      },
    } as unknown as Stripe);

    try {
      const checkoutSessionResponse = await api
        .post(`/api/super-admin/organizations/${organizationId}/subscription/checkout-session`)
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          returnUrl: 'http://localhost:5173/super-admin/saas',
        })
        .expect(200);

      expect(checkoutSessionResponse.body.data.url).toBe('https://checkout.stripe.local/cs_saas_subscription_1');
      expect(checkoutSessionResponse.body.data.sessionId).toBe('cs_saas_subscription_1');
      expect(lastCheckoutSessionPayload?.line_items).toEqual([
        {
          quantity: 1,
          price: 'price_enterprise_annual_base',
        },
        {
          quantity: 12,
          price: 'price_enterprise_annual_seat',
        },
      ]);

      const syncedSubscriptionResponse = await api
        .post(`/api/super-admin/organizations/${organizationId}/subscription/sync`)
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          checkoutSessionId: 'cs_saas_subscription_1',
        })
        .expect(200);

      expect(syncedSubscriptionResponse.body.data.subscription.provider).toBe('STRIPE');
      expect(syncedSubscriptionResponse.body.data.subscription.managedByStripe).toBe(true);
      expect(syncedSubscriptionResponse.body.data.subscription.stripeCustomerId).toBe('cus_saas_subscription_1');
      expect(syncedSubscriptionResponse.body.data.subscription.stripeSubscriptionId).toBe('sub_saas_subscription_1');
      expect(syncedSubscriptionResponse.body.data.organization.billingEmail).toBe(`stripe-billing+${uniqueSuffix}@tenant.local`);

      const missingCatalogPreviewResponse = await api
        .post(`/api/super-admin/organizations/${organizationId}/subscription/preview`)
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          plan: 'BASIC',
          billingCycle: 'ANNUAL',
          seatCount: 5,
          autoRenew: true,
          stripeProrationBehavior: 'none',
        })
        .expect(200);

      expect(missingCatalogPreviewResponse.body.data.executionPath).toBe('STRIPE_UPDATE');
      expect(missingCatalogPreviewResponse.body.data.desiredCatalogSupported).toBe(false);
      expect(missingCatalogPreviewResponse.body.data.requiresCatalogForManagedUpdate).toBe(true);
      expect(missingCatalogPreviewResponse.body.data.canApplyManagedUpdate).toBe(false);

      const updatedManagedCommercialProfileResponse = await api
        .put(`/api/super-admin/organizations/${organizationId}/commercial-profile`)
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          plan: 'PRO',
          isActive: true,
          billingEmail: `stripe-managed+${uniqueSuffix}@tenant.local`,
          stripeProrationBehavior: 'always_invoice',
          branding: {
            displayName: `Tenant ${uniqueSuffix} Premium`,
            mark: 'TP',
            primaryColor: '#7c3aed',
            accentColor: '#f59e0b',
            supportEmail: `vip+${uniqueSuffix}@tenant.local`,
            publicHost: `${organizationSlug}.enterprise.local`,
          },
          featureFlags: {
            multiTenant: true,
            clientApp: true,
            smartbill: true,
            corporateBilling: true,
            reports: true,
            promoCodes: true,
            selfServiceSignup: true,
          },
          subscription: {
            status: 'ACTIVE',
            billingCycle: 'MONTHLY',
            seatCount: 15,
            autoRenew: false,
            renewsAt: '2027-05-01T00:00:00.000Z',
            trialEndsAt: '2026-04-01T00:00:00.000Z',
          },
        })
        .expect(200);

      expect(updatedManagedCommercialProfileResponse.body.data.organization.plan).toBe('PRO');
      expect(updatedManagedCommercialProfileResponse.body.data.organization.billingEmail).toBe(
        `stripe-managed+${uniqueSuffix}@tenant.local`
      );
      expect(updatedManagedCommercialProfileResponse.body.data.subscription.billingCycle).toBe('MONTHLY');
      expect(updatedManagedCommercialProfileResponse.body.data.subscription.seatCount).toBe(15);
      expect(updatedManagedCommercialProfileResponse.body.data.subscription.autoRenew).toBe(false);
      expect(lastStripeCustomerUpdatePayload?.email).toBe(`stripe-managed+${uniqueSuffix}@tenant.local`);
      expect(lastStripeSubscriptionUpdatePayload?.proration_behavior).toBe('always_invoice');
      expect(lastStripeSubscriptionUpdatePayload?.cancel_at_period_end).toBe(true);
      expect(lastStripeSubscriptionUpdatePayload?.items).toEqual([
        {
          id: 'si_saas_base',
          price: 'price_pro_monthly_base',
          quantity: 1,
          metadata: {
            billingComponent: 'base',
            plan: 'PRO',
          },
        },
        {
          id: 'si_saas_seat',
          price: 'price_pro_monthly_seat',
          quantity: 15,
          metadata: {
            billingComponent: 'seat',
            plan: 'PRO',
          },
        },
      ]);

      const billingPortalResponse = await api
        .post(`/api/super-admin/organizations/${organizationId}/subscription/billing-portal`)
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          returnUrl: 'http://localhost:5173/super-admin/saas',
        })
        .expect(200);

      expect(billingPortalResponse.body.data.url).toBe('https://billing.stripe.local/portal-session-1');

      managedStripeSubscriptionState.status = 'canceled';

      const subscriptionWebhookPayload = JSON.stringify({
        id: 'evt_saas_subscription_deleted',
        object: 'event',
        type: 'customer.subscription.deleted',
        created: 1_800_000_100,
        data: {
          object: {
            id: 'sub_saas_subscription_1',
            object: 'subscription',
            status: 'canceled',
            customer: 'cus_saas_subscription_1',
            metadata: {
              organizationId,
              seatCount: '12',
              billingCycle: 'ANNUAL',
            },
          },
        },
      });

      const subscriptionWebhookResponse = await api
        .post('/api/payments/webhook')
        .set('Stripe-Signature', 'saas-test-signature')
        .set('Content-Type', 'application/json')
        .send(subscriptionWebhookPayload)
        .expect(200);

      expect(subscriptionWebhookResponse.body.data.eventType).toBe('customer.subscription.deleted');
      expect(subscriptionWebhookResponse.body.data.applied).toBe(true);

      const commercialProfileAfterStripeResponse = await api
        .get(`/api/super-admin/organizations/${organizationId}/commercial-profile`)
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .expect(200);

      expect(commercialProfileAfterStripeResponse.body.data.subscription.status).toBe('CANCELLED');
      expect(commercialProfileAfterStripeResponse.body.data.subscription.provider).toBe('STRIPE');
      expect(commercialProfileAfterStripeResponse.body.data.subscription.managedByStripe).toBe(true);
      expect(commercialProfileAfterStripeResponse.body.data.subscription.stripeCurrentPeriodEnd).toEqual(expect.any(String));
    } finally {
      paymentsServiceTesting.setStripeClient(null);
    }
  });

  it('serves public map config and creates rides from org pricing rules plus promo codes', async () => {
    const mapConfigResponse = await api.get('/api/map-config').expect(200);

    expect(mapConfigResponse.body.data.center).toEqual({
      lat: 47.1585,
      lng: 27.6014,
    });
    expect(mapConfigResponse.body.data.bounds).toEqual({
      latMin: 47.1085,
      latMax: 47.2085,
      lngMin: 27.5014,
      lngMax: 27.7014,
    });
    expect(mapConfigResponse.body.data.label).toBe('Iași');

    const accessToken = await loginAsDispatcher(api);
    const createRideResponse = await api
      .post('/api/rides')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        pickupAddress: 'Aeroport Iași',
        dropoffAddress: 'Palas Iași',
        pickupLat: 47.1905,
        pickupLng: 27.6105,
        dropoffLat: 47.1582,
        dropoffLng: 27.6014,
        promoCode: 'WELCOME10',
        notes: 'Pricing sprint integration test',
      })
      .expect(201);

    expect(createRideResponse.body.data.zoneName).toBe('Nord');
    expect(createRideResponse.body.data.promoCode).toBe('WELCOME10');
    expect(createRideResponse.body.data.promoDiscount).toBeGreaterThan(0);
    expect(createRideResponse.body.data.priceBeforeDiscount).toBeGreaterThan(createRideResponse.body.data.price);
    expect(createRideResponse.body.data.appliedPricingRules).toContain('Supliment zonă premium nord');

    const promoCode = await prismaClient.promoCode.findUnique({
      where: {
        code_organizationId: {
          code: 'WELCOME10',
          organizationId: seededOrganizationId,
        },
      },
    });

    expect(promoCode?.usedCount).toBe(1);
  });

  it('authenticates clients with OTP, lets them create rides and exposes issued invoices', async () => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const phone = `+4074${uniqueSuffix}`;
    const adminAccessToken = await loginAsAdmin(api);
    const otpFlowStartedAt = new Date();

    const sendOtpResponse = await api.post('/api/client/auth/send-otp').send({ phone }).expect(200);

    expect(sendOtpResponse.body.data.ttlSeconds).toBeGreaterThan(0);
    expect(sendOtpResponse.body.data.debugCode).toMatch(/^\d{6}$/);

    const verifyOtpResponse = await api
      .post('/api/client/auth/verify-otp')
      .send({
        phone,
        code: sendOtpResponse.body.data.debugCode as string,
        name: `Client ${uniqueSuffix}`,
        email: `client+${uniqueSuffix}@taxi.local`,
      })
      .expect(200);

    const clientAccessToken = verifyOtpResponse.body.data.accessToken as string;
    const clientId = verifyOtpResponse.body.data.client.id as string;
    const otpAuditEntries = await prismaClient.auditLog.findMany({
      where: {
        createdAt: {
          gte: otpFlowStartedAt,
        },
        action: {
          in: ['CLIENT_OTP_SENT', 'CLIENT_OTP_VERIFIED'],
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        action: true,
        entityId: true,
      },
    });

    expect(otpAuditEntries.map((entry) => entry.action)).toEqual(expect.arrayContaining(['CLIENT_OTP_SENT', 'CLIENT_OTP_VERIFIED']));
    expect(otpAuditEntries.find((entry) => entry.action === 'CLIENT_OTP_VERIFIED')?.entityId).toBe(clientId);

    const profileResponse = await api
      .get('/api/client/profile')
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);

    expect(profileResponse.body.data.id).toBe(clientId);
    expect(profileResponse.body.data.phone).toBe(phone);

    const createSavedAddressResponse = await api
      .post('/api/client/saved-addresses')
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .send({
        label: 'Acasă',
        address: 'Piața Unirii Iași',
      })
      .expect(201);

    const savedAddressId = createSavedAddressResponse.body.data.id as string;

    expect(createSavedAddressResponse.body.data.label).toBe('Acasă');
    expect(createSavedAddressResponse.body.data.address).toBe('Piața Unirii Iași');

    const savedAddressesResponse = await api
      .get('/api/client/saved-addresses')
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);

    expect(savedAddressesResponse.body.data.some((address: { id: string }) => address.id === savedAddressId)).toBe(true);

    const useSavedAddressResponse = await api
      .post(`/api/client/saved-addresses/${savedAddressId}/use`)
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);

    expect(useSavedAddressResponse.body.data.id).toBe(savedAddressId);
    expect(useSavedAddressResponse.body.data.lastUsedAt).toEqual(expect.any(String));

    const estimateResponse = await api
      .get('/api/client/price-estimate')
      .query({
        pickupAddress: 'Piața Unirii Iași',
        dropoffAddress: 'Aeroport Iași',
      })
      .expect(200);

    expect(estimateResponse.body.data.price).toBeGreaterThan(0);

    const createRideResponse = await api
      .post('/api/client/rides')
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .send({
        pickupAddress: 'Piața Unirii Iași',
        dropoffAddress: 'Aeroport Iași',
        paymentMethod: 'CARD',
        notes: 'Client app integration test',
      })
      .expect(201);

    const clientRideId = createRideResponse.body.data.id as string;

    expect(createRideResponse.body.data.clientId).toBe(clientId);
    expect(['PENDING', 'ASSIGNED']).toContain(createRideResponse.body.data.status);

    const trackingStateResponse = await api
      .get(`/api/client/rides/${clientRideId}/tracking`)
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);

    expect(trackingStateResponse.body.data.ride.id).toBe(clientRideId);
    expect(['PENDING', 'ASSIGNED']).toContain(trackingStateResponse.body.data.ride.status);
    expect(trackingStateResponse.body.data.token).toEqual(expect.any(String));

    const historyResponse = await api
      .get('/api/client/rides/history')
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);

    expect(historyResponse.body.data.some((ride: { id: string }) => ride.id === clientRideId)).toBe(true);

    await prismaClient.ride.update({
      where: {
        id: clientRideId,
      },
      data: {
        driverId: seededDriverId,
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });

    const ratingResponse = await api
      .post(`/api/client/rides/${clientRideId}/rating`)
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .send({
        score: 5,
        comment: 'Șofer prompt și cursă foarte bună.',
      })
      .expect(201);

    expect(ratingResponse.body.data.rideId).toBe(clientRideId);
    expect(ratingResponse.body.data.score).toBe(5);

    const ratedRide = await prismaClient.ride.findUnique({
      where: {
        id: clientRideId,
      },
      include: {
        rating: true,
      },
    });

    expect(ratedRide?.rating?.score).toBe(5);
    expect(ratedRide?.rating?.comment).toBe('Șofer prompt și cursă foarte bună.');

    const { paymentsServiceTesting } = await import('@/modules/payments/payments.service');

    paymentsServiceTesting.setStripeClient({
      paymentIntents: {
        create: async () => ({
          id: 'pi_client_completed_ride',
          client_secret: 'pi_client_completed_ride_secret_123',
          status: 'requires_payment_method',
        }),
        retrieve: async () => ({
          id: 'pi_client_completed_ride',
          client_secret: 'pi_client_completed_ride_secret_123',
          status: 'succeeded',
          amount: 2190,
          amount_received: 2190,
          created: 1_700_000_600,
          currency: 'ron',
          metadata: {
            rideId: clientRideId,
            receiptEmail: `client+${uniqueSuffix}@taxi.local`,
          },
          payment_method: 'pm_client_completed_ride',
          latest_charge: {
            id: 'ch_client_completed_ride',
            receipt_url: 'https://stripe.local/receipts/pi_client_completed_ride',
          },
        }),
      },
    } as unknown as Stripe);

    try {
      const createIntentResponse = await api
        .post(`/api/client/rides/${clientRideId}/payment-intent`)
        .set('Authorization', `Bearer ${clientAccessToken}`)
        .send({
          receiptEmail: `client+${uniqueSuffix}@taxi.local`,
        })
        .expect(200);

      expect(createIntentResponse.body.data.clientSecret).toBe('pi_client_completed_ride_secret_123');

      const paymentResponse = await api
        .get(`/api/client/rides/${clientRideId}/payment`)
        .set('Authorization', `Bearer ${clientAccessToken}`)
        .expect(200);

      expect(paymentResponse.body.data.status).toBe('PENDING');
      expect(paymentResponse.body.data.stripePaymentIntentId).toBe('pi_client_completed_ride');
      expect(paymentResponse.body.data.stripeClientSecret).toBe('pi_client_completed_ride_secret_123');

      const syncedPaymentResponse = await api
        .post(`/api/client/rides/${clientRideId}/payment/sync`)
        .set('Authorization', `Bearer ${clientAccessToken}`)
        .expect(200);

      expect(syncedPaymentResponse.body.data.status).toBe('COMPLETED');
      expect(syncedPaymentResponse.body.data.stripePaymentIntentId).toBe('pi_client_completed_ride');
      expect(syncedPaymentResponse.body.data.receiptUrl).toBe('https://stripe.local/receipts/pi_client_completed_ride');
      expect(syncedPaymentResponse.body.data.invoiceNumber).toEqual(expect.any(String));
    } finally {
      paymentsServiceTesting.setStripeClient(null);
    }

    const invoiceIssueResponse = await api
      .post('/api/billing/invoices/issue')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        rideId: clientRideId,
      })
      .expect(201);

    expect(invoiceIssueResponse.body.data.clientId).toBe(clientId);
    expect(invoiceIssueResponse.body.data.invoiceNumber).toEqual(expect.any(String));

    const invoicesResponse = await api
      .get('/api/client/invoices')
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);

    expect(invoicesResponse.body.data.some((invoice: { id: string }) => invoice.id === invoiceIssueResponse.body.data.id)).toBe(true);

    await api
      .delete(`/api/client/saved-addresses/${savedAddressId}`)
      .set('Authorization', `Bearer ${clientAccessToken}`)
      .expect(200);
  });

  it('keeps resend cooldown active and blocks OTP verification after repeated invalid codes', async () => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const phone = `+4075${uniqueSuffix}`;
    const otpFlowStartedAt = new Date();

    const sendOtpResponse = await api.post('/api/client/auth/send-otp').send({ phone }).expect(200);
    const issuedCode = sendOtpResponse.body.data.debugCode as string;

    expect(issuedCode).toMatch(/^\d{6}$/);

    const resendBlockedResponse = await api.post('/api/client/auth/send-otp').send({ phone }).expect(409);

    expect(resendBlockedResponse.body.code).toBe('CLIENT_OTP_RATE_LIMITED');
    expect(resendBlockedResponse.body.message).toBe('Poți solicita un nou cod după expirarea cooldown-ului.');

    await api.post('/api/client/auth/verify-otp').send({ phone, code: '000000' }).expect(401);
    await api.post('/api/client/auth/verify-otp').send({ phone, code: '111111' }).expect(401);

    const thresholdResponse = await api.post('/api/client/auth/verify-otp').send({ phone, code: '222222' }).expect(429);

    expect(thresholdResponse.body.code).toBe('CLIENT_OTP_VERIFY_BLOCKED');
    expect(thresholdResponse.body.message).toBe('Prea multe încercări greșite. Verificarea codului OTP este blocată temporar.');

    const blockedCorrectCodeResponse = await api
      .post('/api/client/auth/verify-otp')
      .send({ phone, code: issuedCode })
      .expect(429);

    expect(blockedCorrectCodeResponse.body.code).toBe('CLIENT_OTP_VERIFY_BLOCKED');

    const otpAuditEntries = await prismaClient.auditLog.findMany({
      where: {
        createdAt: {
          gte: otpFlowStartedAt,
        },
        action: {
          in: [
            'CLIENT_OTP_SENT',
            'CLIENT_OTP_SEND_RATE_LIMITED',
            'CLIENT_OTP_VERIFY_FAILED',
            'CLIENT_OTP_VERIFY_BLOCKED',
          ],
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
      select: {
        action: true,
      },
    });

    expect(otpAuditEntries.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'CLIENT_OTP_SENT',
        'CLIENT_OTP_SEND_RATE_LIMITED',
        'CLIENT_OTP_VERIFY_FAILED',
        'CLIENT_OTP_VERIFY_BLOCKED',
      ])
    );
    expect(otpAuditEntries.filter((entry) => entry.action === 'CLIENT_OTP_VERIFY_FAILED')).toHaveLength(2);
    expect(otpAuditEntries.filter((entry) => entry.action === 'CLIENT_OTP_VERIFY_BLOCKED').length).toBeGreaterThanOrEqual(2);
  });

  it('rejects unsupported report export formats', async () => {
    const accessToken = await loginAsAdmin(api);

    await api
      .post('/api/reports/export')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        format: 'XLSX',
      })
      .expect(400);
  });

  it('lists available drivers and supports manual ride reassignment plus operational cancellation', async () => {
    const { rideOfferQueueService } = await import('@/modules/rides/infrastructure/services/ride-offer-queue.service');
    const rideOfferQueue = rideOfferQueueService.getQueue();
    const dispatchDriverIds = [seededDriverId, seededDriver4Id];

    await rideOfferQueue.pause(true);

    try {
    await prismaClient.ride.updateMany({
      where: {
        status: {
          in: ['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'],
        },
      },
      data: {
        status: 'CANCELLED',
        cancelReason: 'DISPATCHER_DECISION',
        cancelledAt: new Date(),
        cancelledBy: seededAdminUserId,
      },
    });

    await prismaClient.driver.updateMany({
      data: {
        status: 'OFFLINE',
      },
    });

    await prismaClient.driver.updateMany({
      where: {
        id: {
          in: dispatchDriverIds,
        },
      },
      data: {
        status: 'DISPONIBIL',
      },
    });

    const accessToken = await loginAsAdmin(api);
    const availableDriversResponse = await api
      .get('/api/drivers/available')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const availableDrivers = availableDriversResponse.body.data as Array<{ id: string; status: string; isActive?: boolean }>;

    expect(availableDrivers.length).toBe(2);
    expect(availableDrivers.every((driver) => driver.status === 'DISPONIBIL')).toBe(true);
    expect(availableDrivers.every((driver) => driver.isActive === true)).toBe(true);
    expect(availableDrivers.map((driver) => driver.id).sort()).toEqual([...dispatchDriverIds].sort());

    const createRideResponse = await api
      .post('/api/rides')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        pickupAddress: 'Bulevardul Stefan cel Mare 1, Iasi',
        dropoffAddress: 'Soseaua Nicolina 10, Iasi',
        notes: 'Ride used for manual dispatch operations',
      })
      .expect(201);

    expect(createRideResponse.body.data.status).toBe('ASSIGNED');
    expect(createRideResponse.body.data.driverId).toEqual(expect.any(String));

    const rideId = createRideResponse.body.data.id as string;
    const previousDriverId = createRideResponse.body.data.driverId as string;
    const nextDriverId = dispatchDriverIds.find((driverId) => driverId !== previousDriverId);

    expect(nextDriverId).toEqual(expect.any(String));

    const activeRidesResponse = await api
      .get('/api/rides/active')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect((activeRidesResponse.body.data as Array<{ id: string }>).some((ride) => ride.id === rideId)).toBe(true);

    const reassignResponse = await api
      .post(`/api/rides/${rideId}/reassign`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        driverId: nextDriverId,
        reason: 'Problemă mecanică vehicul',
      })
      .expect(200);

    expect(reassignResponse.body.data.driverId).toBe(nextDriverId);
    expect(reassignResponse.body.data.status).toBe('ASSIGNED');

    const reassignOutboxEvent = await waitForOutboxEvent(prismaClient, {
      aggregateType: 'ride',
      aggregateId: rideId,
      eventType: 'ride.reassigned',
    });

    expect(reassignOutboxEvent.payload).toMatchObject({
      payload: {
        rideId,
        previousDriverId,
        newDriverId: nextDriverId,
        source: 'MANUAL_REASSIGN',
        reason: 'Problemă mecanică vehicul',
        requestedByUserId: seededAdminUserId,
      },
    });

    const dispatchOverviewResponse = await api
      .get('/api/dispatch/overview')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(dispatchOverviewResponse.body.data.assignmentRationaleByRideId[rideId]).toMatchObject({
      latestAssignmentRequested: {
        rideId,
        driverId: nextDriverId,
        source: 'MANUAL_REASSIGN',
        previousDriverId,
        reason: 'Problemă mecanică vehicul',
        requestedByUserId: seededAdminUserId,
      },
      latestReassignment: {
        rideId,
        previousDriverId,
        newDriverId: nextDriverId,
        source: 'MANUAL_REASSIGN',
        reason: 'Problemă mecanică vehicul',
        requestedByUserId: seededAdminUserId,
      },
    });
    expect(dispatchOverviewResponse.body.data.sla).toMatchObject({
      oldestPendingRideMinutes: expect.any(Number),
      pendingOver5Minutes: expect.any(Number),
      pendingOver10Minutes: expect.any(Number),
      assignedAwaitingPickup: expect.any(Number),
      driverEnRoute: expect.any(Number),
      assignedOver10Minutes: expect.any(Number),
      driverEnRouteOver15Minutes: expect.any(Number),
      corporatePendingRides: expect.any(Number),
      corporateOver5Minutes: expect.any(Number),
    });
    expect(Array.isArray(dispatchOverviewResponse.body.data.demandHotspots)).toBe(true);

    const reassignedRide = await prismaClient.ride.findUnique({
      where: { id: rideId },
    });
    const [releasedDriver, pendingResponseDriver, reassignAuditLog] = await Promise.all([
      prismaClient.driver.findUnique({ where: { id: previousDriverId } }),
      prismaClient.driver.findUnique({ where: { id: nextDriverId! } }),
      prismaClient.auditLog.findFirst({
        where: {
          action: 'RIDE_REASSIGNED',
          entityId: rideId,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
    ]);

    expect(reassignedRide?.driverId).toBe(nextDriverId);
    expect(reassignedRide?.status).toBe('ASSIGNED');
    expect(releasedDriver?.status).toBe('DISPONIBIL');
    expect(pendingResponseDriver?.status).toBe('PENDING_RESPONSE');
    expect(reassignAuditLog?.userId).toBe(seededAdminUserId);

    const cancelResponse = await api
      .post(`/api/rides/${rideId}/cancel`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        reason: 'CLIENT_REQUEST',
        notes: 'Clientul a anulat telefonic.',
      })
      .expect(200);

    expect(cancelResponse.body.data.status).toBe('CANCELLED');
    expect(cancelResponse.body.data.cancelReason).toBe('CLIENT_REQUEST');

    const [cancelledRide, restoredDriver, cancelAuditLog] = await Promise.all([
      prismaClient.ride.findUnique({
        where: { id: rideId },
      }),
      prismaClient.driver.findUnique({ where: { id: nextDriverId! } }),
      prismaClient.auditLog.findFirst({
        where: {
          action: 'RIDE_CANCELLED',
          entityId: rideId,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
    ]);

    expect(cancelledRide?.status).toBe('CANCELLED');
    expect(cancelledRide?.cancelReason).toBe('CLIENT_REQUEST');
    expect(cancelledRide?.cancelledBy).toBe(seededAdminUserId);
    expect(cancelledRide?.cancelledAt).not.toBeNull();
    expect(restoredDriver?.status).toBe('DISPONIBIL');
    expect(cancelAuditLog?.userId).toBe(seededAdminUserId);

    const historyResponse = await api
      .get(`/api/rides/${rideId}/history`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(historyResponse.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'CREATED',
        }),
        expect.objectContaining({
          type: 'REASSIGNED',
          metadata: expect.objectContaining({
            reason: 'Problemă mecanică vehicul',
          }),
        }),
        expect.objectContaining({
          type: 'CANCELLED',
          reason: 'CLIENT_REQUEST',
        }),
      ])
    );

    const activeRidesAfterCancelResponse = await api
      .get('/api/rides/active')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect((activeRidesAfterCancelResponse.body.data as Array<{ id: string }>).some((ride) => ride.id === rideId)).toBe(false);
    } finally {
      await rideOfferQueue.resume(true);
    }
  });

  it('lists rides with server-side filtering, search and pagination', async () => {
    const accessToken = await loginAsAdmin(api);
    const testPrefix = `Filtru UI scale ${Date.now()}`;
    const dispatchDriverIds = [seededDriverId, seededDriver3Id];
    const createdRideIds: string[] = [];

    try {
      await prismaClient.ride.updateMany({
        where: {
          status: {
            in: ['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'],
          },
        },
        data: {
          status: 'CANCELLED',
          cancelReason: 'DISPATCHER_DECISION',
          cancelledAt: new Date(),
          cancelledBy: seededAdminUserId,
        },
      });

      await prismaClient.driver.updateMany({
        data: {
          status: 'OFFLINE',
        },
      });

      await prismaClient.driver.updateMany({
        where: {
          id: {
            in: dispatchDriverIds,
          },
        },
        data: {
          status: 'DISPONIBIL',
        },
      });

      const firstRideResponse = await api
        .post('/api/rides')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          pickupAddress: `${testPrefix} Alpha`,
          dropoffAddress: 'Bulevardul Carol I 1, Iasi',
          notes: 'server-side-filter-alpha',
        })
        .expect(201);

      const secondRideResponse = await api
        .post('/api/rides')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          pickupAddress: `${testPrefix} Beta`,
          dropoffAddress: 'Strada Palat 5, Iasi',
          notes: 'server-side-filter-beta',
        })
        .expect(201);

      const firstRideId = firstRideResponse.body.data.id as string;
      const secondRideId = secondRideResponse.body.data.id as string;
      createdRideIds.push(firstRideId, secondRideId);

      expect(firstRideResponse.body.data.status).toBe('ASSIGNED');
      expect(secondRideResponse.body.data.status).toBe('ASSIGNED');

      await prismaClient.ride.update({
        where: {
          id: firstRideId,
        },
        data: {
          status: 'COMPLETED',
          startedAt: new Date(),
          completedAt: new Date(),
        },
      });

      const pagedListResponse = await api
        .get('/api/rides')
        .set('Authorization', `Bearer ${accessToken}`)
        .query({
          search: testPrefix,
          page: 1,
          pageSize: 1,
        })
        .expect(200);

      expect(pagedListResponse.body.data).toMatchObject({
        total: 2,
        page: 1,
        pageSize: 1,
      });
      expect(pagedListResponse.body.data.items).toHaveLength(1);
      expect((pagedListResponse.body.data.items as Array<{ pickupAddress: string }>)[0].pickupAddress).toContain(testPrefix);

      const completedListResponse = await api
        .get('/api/rides')
        .set('Authorization', `Bearer ${accessToken}`)
        .query({
          status: 'COMPLETED',
          search: testPrefix,
        })
        .expect(200);

      expect(completedListResponse.body.data.items).toHaveLength(1);
      expect(completedListResponse.body.data.items[0].id).toBe(firstRideId);

      const activeListResponse = await api
        .get('/api/rides/active')
        .set('Authorization', `Bearer ${accessToken}`)
        .query({
          status: 'ASSIGNED',
          search: `${testPrefix} Beta`,
        })
        .expect(200);

      expect(activeListResponse.body.data).toHaveLength(1);
      expect(activeListResponse.body.data[0].id).toBe(secondRideId);

      const driverFilteredActiveResponse = await api
        .get('/api/rides/active')
        .set('Authorization', `Bearer ${accessToken}`)
        .query({
          driverId: secondRideResponse.body.data.driverId as string,
          search: testPrefix,
        })
        .expect(200);

      expect(driverFilteredActiveResponse.body.data).toHaveLength(1);
      expect(driverFilteredActiveResponse.body.data[0].id).toBe(secondRideId);
    } finally {
      if (createdRideIds.length) {
        await prismaClient.ride.updateMany({
          where: {
            id: {
              in: createdRideIds,
            },
          },
          data: {
            status: 'CANCELLED',
            cancelReason: 'DISPATCHER_DECISION',
            cancelledAt: new Date(),
            cancelledBy: seededAdminUserId,
          },
        });
      }
    }
  });

  it('creates shift templates, schedules shifts and exposes them in audit logs', async () => {
    const accessToken = await loginAsAdmin(api);

    const createTemplateResponse = await api
      .post('/api/shifts/templates')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Tura audit sprint',
        startHour: 7,
        endHour: 15,
        daysOfWeek: [1, 2, 3, 4, 5],
        minDrivers: 3,
      })
      .expect(201);

    expect(createTemplateResponse.body.data.name).toBe('Tura audit sprint');

    const createShiftResponse = await api
      .post('/api/shifts')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        driverId: seededDriverId,
        vehicleId: '10000000-0000-0000-0000-000000000001',
        templateId: createTemplateResponse.body.data.id as string,
        startTime: '2026-03-26T07:00:00.000Z',
        endTime: '2026-03-26T15:00:00.000Z',
        notes: 'Shift integration test',
      })
      .expect(201);

    expect(createShiftResponse.body.data.driverId).toBe(seededDriverId);
    expect(createShiftResponse.body.data.status).toBe('SCHEDULED');

    const shiftId = createShiftResponse.body.data.id as string;

    await api
      .post(`/api/shifts/${shiftId}/check-in`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const checkOutResponse = await api
      .post(`/api/shifts/${shiftId}/check-out`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(checkOutResponse.body.data.status).toBe('COMPLETED');
    expect(checkOutResponse.body.data.actualEnd).toEqual(expect.any(String));

    const listResponse = await api
      .get('/api/shifts')
      .query({
        startDate: '2026-03-25T00:00:00.000Z',
        endDate: '2026-03-27T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect((listResponse.body.data as Array<{ id: string }>).some((shift) => shift.id === shiftId)).toBe(true);

    const auditResponse = await api
      .get('/api/audit-logs')
      .query({
        entityType: 'Shift',
        search: shiftId,
      })
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(auditResponse.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityType: 'Shift',
          entityId: shiftId,
        }),
      ])
    );
  });

  it('creates a vehicle and persists a published outbox event', async () => {
    const accessToken = await loginAsAdmin(api);
    const createResponse = await api
      .post('/api/vehicles')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        plateNumber: 'B-404-NEW',
        brand: 'Honda',
        model: 'Civic',
        year: 2022,
        vin: '2HGFC2F69NH123456',
        color: 'Albastru',
        category: 'SEDAN',
        seats: 4,
        kmTotal: 1200,
        itpExpiry: '2027-03-20',
        rcaExpiry: '2027-03-20',
        revizieExpiry: '2026-09-15',
        rovinietaExpiry: '2026-12-01',
        status: 'ACTIV',
      })
      .expect(201);

    expect(createResponse.body.data.plateNumber).toBe('B-404-NEW');

    const createdVehicle = await prismaClient.vehicle.findUnique({
      where: { id: createResponse.body.data.id as string },
    });
    expect(createdVehicle?.plateNumber).toBe('B-404-NEW');

    const createdEvent = await waitForOutboxEvent(prismaClient, {
      aggregateType: 'vehicle',
      aggregateId: createResponse.body.data.id as string,
      eventType: 'vehicle.created',
    });

    expect(createdEvent).not.toBeNull();
    expect(createdEvent?.publishedAt).not.toBeNull();
  });

  it('updates driver availability via PUT and persists a published outbox event', async () => {
    const accessToken = await loginAsAdmin(api);
    const driverId = '20000000-0000-0000-0000-000000000001';

    const updateResponse = await api
      .put(`/api/drivers/${driverId}/availability`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        status: 'OFFLINE',
      })
      .expect(200);

    expect(updateResponse.body.data.status).toBe('OFFLINE');

    const updatedDriver = await prismaClient.driver.findUnique({
      where: { id: driverId },
    });
    expect(updatedDriver?.status).toBe('OFFLINE');

    const availabilityEvent = await waitForOutboxEvent(
      prismaClient,
      {
        aggregateType: 'driver',
        aggregateId: driverId,
        eventType: 'driver.availability-changed',
      },
      {
        createdAt: 'desc',
      }
    );

    expect(availabilityEvent).not.toBeNull();
    expect(availabilityEvent?.publishedAt).not.toBeNull();
    expect((availabilityEvent?.payload as { payload: { nextStatus: string } }).payload.nextStatus).toBe('OFFLINE');
  });

  it('uploads avatar and document images directly on the driver record', async () => {
    const accessToken = await loginAsAdmin(api);
    const driverId = '20000000-0000-0000-0000-000000000001';

    const avatarResponse = await api
      .post(`/api/drivers/${driverId}/avatar`)
      .set('Authorization', `Bearer ${accessToken}`)
      .attach('file', pngFileBuffer, {
        filename: 'avatar-sofer.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(avatarResponse.body.data.avatar.fileName).toBe('avatar-sofer.png');
    expect(avatarResponse.body.data.avatar.mimeType).toBe('image/png');
    expect(avatarResponse.body.data.avatar.downloadUrl).toBe(`/api/drivers/${driverId}/avatar/file`);

    const documentResponse = await api
      .post(`/api/drivers/${driverId}/documents`)
      .set('Authorization', `Bearer ${accessToken}`)
      .field('documentType', 'PERMIS_FATA')
      .field('issuedAt', '2025-03-20')
      .field('expiresAt', '2035-03-20')
      .field('notes', 'Permis scanat fata')
      .attach('file', jpegFileBuffer, {
        filename: 'permis-fata.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    const uploadedDocument = (documentResponse.body.data.documents as Array<{ id: string; fileName: string }>).find(
      (entry) => entry.fileName === 'permis-fata.jpg'
    );

    expect(uploadedDocument).toBeDefined();

    const storedDriver = await prismaClient.driver.findUnique({
      where: { id: driverId },
      select: {
        avatar: true,
        documents: true,
      },
    });

    expect(storedDriver?.avatar).not.toBeNull();
    expect(storedDriver?.documents).toBeInstanceOf(Array);

    const avatarDownloadResponse = await api
      .get(`/api/drivers/${driverId}/avatar/file`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(avatarDownloadResponse.headers['content-disposition']).toBe('attachment; filename="avatar-sofer.png"');
    expect(avatarDownloadResponse.headers['x-content-type-options']).toBe('nosniff');
    expect(avatarDownloadResponse.headers['content-type']).toBe('image/png');

    const documentDownloadResponse = await api
      .get(`/api/drivers/${driverId}/documents/${uploadedDocument!.id}/file`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(documentDownloadResponse.headers['content-disposition']).toBe('attachment; filename="permis-fata.jpg"');
    expect(documentDownloadResponse.headers['x-content-type-options']).toBe('nosniff');
    expect(documentDownloadResponse.headers['content-type']).toBe('image/jpeg');
  });

  it('creates, documents, assigns and approves a new driver onboarding dossier', async () => {
    const accessToken = await loginAsAdmin(api);
    const uniqueSuffix = Date.now().toString().slice(-6);

    const createResponse = await api
      .post('/api/drivers/onboard')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        firstName: 'Onboard',
        lastName: `Driver ${uniqueSuffix}`,
        email: `onboard.${uniqueSuffix}@taxi.local`,
        phone: `0712${uniqueSuffix}`,
        cnp: `1980101${uniqueSuffix}`,
        address: 'Strada Onboarding 10, Iasi',
        licenseNumber: `B${uniqueSuffix}`,
        licenseCategory: 'B',
        licenseExpiry: '2032-03-20',
        hiredAt: '2026-03-20',
      })
      .expect(201);

    const driverId = createResponse.body.data.id as string;

    expect(createResponse.body.data.onboardingStatus).toBe('PENDING_DOCUMENTS');
    expect(createResponse.body.data.onboardingStep).toBe(2);
    expect(createResponse.body.data.isActive).toBe(false);
    expect(createResponse.body.data.email).toBe(`onboard.${uniqueSuffix}@taxi.local`);

    const requiredDocuments = [
      ['IDENTITY_CARD', 'carte-identitate.pdf'],
      ['DRIVER_LICENSE', 'permis.pdf'],
      ['TAXI_AUTHORIZATION', 'autorizatie-taxi.pdf'],
      ['MEDICAL_CERTIFICATE', 'adeverinta-medicala.pdf'],
    ] as const;

    for (const [type, fileName] of requiredDocuments) {
      const uploadResponse = await api
        .post(`/api/drivers/${driverId}/documents`)
        .set('Authorization', `Bearer ${accessToken}`)
        .field('type', type)
        .field('issuedAt', '2026-03-20')
        .field('expiresAt', '2032-03-20')
        .field('notes', `Document ${type} încărcat pentru onboarding`)
        .attach('file', pdfFileBuffer, {
          filename: fileName,
          contentType: 'application/pdf',
        })
        .expect(201);

      expect(uploadResponse.body.data.type).toBe(type);
      expect(uploadResponse.body.data.status).toBe('PENDING');
      expect(uploadResponse.body.data.previewUrl).toBe(`/api/drivers/${driverId}/documents/${uploadResponse.body.data.id as string}/preview`);
    }

    const driverAfterDocuments = await prismaClient.driver.findUnique({
      where: { id: driverId },
      select: {
        onboardingStatus: true,
        onboardingStep: true,
      },
    });

    expect(driverAfterDocuments?.onboardingStatus).toBe('PENDING_VEHICLE');
    expect(driverAfterDocuments?.onboardingStep).toBe(3);

    const onboardingVehicle = await prismaClient.vehicle.create({
      data: {
        plateNumber: `B-${uniqueSuffix}`,
        brand: 'Skoda',
        model: 'Octavia',
        year: 2023,
        vin: `VINONBOARDX${uniqueSuffix}`,
        color: 'Argintiu',
        category: 'SEDAN',
        seats: 4,
        kmTotal: 12_500,
        itpExpiry: new Date('2027-03-20'),
        rcaExpiry: new Date('2027-03-20'),
        revizieExpiry: new Date('2026-09-20'),
        rovinietaExpiry: new Date('2026-12-20'),
        status: 'ACTIV',
      },
    });

    const assignResponse = await api
      .post(`/api/drivers/${driverId}/vehicle`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        vehicleId: onboardingVehicle.id,
      })
      .expect(200);

    expect(assignResponse.body.data.onboardingStatus).toBe('PENDING_REVIEW');
    expect(assignResponse.body.data.currentVehicleId).toBe(onboardingVehicle.id);

    const pendingReviewResponse = await api
      .get('/api/drivers/pending-review')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const pendingDriver = (pendingReviewResponse.body.data as Array<{ id: string; documents?: Array<{ type: string }> }>).find(
      (entry) => entry.id === driverId
    );

    expect(pendingDriver).toBeDefined();
    expect(
      pendingDriver?.documents?.filter((document) => requiredDocuments.some(([type]) => type === document.type)) ?? []
    ).toHaveLength(requiredDocuments.length);

    await api
      .post(`/api/drivers/${driverId}/review`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        decision: 'APPROVE',
      })
      .expect(200);

    const approvedDriver = await prismaClient.driver.findUnique({
      where: { id: driverId },
      include: {
        user: true,
        documentFiles: true,
      },
    });

    expect(approvedDriver?.onboardingStatus).toBe('APPROVED');
    expect(approvedDriver?.onboardingStep).toBe(4);
    expect(approvedDriver?.activatedBy).toBe(seededAdminUserId);
    expect(approvedDriver?.activatedAt).not.toBeNull();
    expect(approvedDriver?.currentVehicleId).toBe(onboardingVehicle.id);
    expect(approvedDriver?.user.isActive).toBe(true);
    expect(approvedDriver?.documentFiles).toHaveLength(requiredDocuments.length);
    expect(approvedDriver?.documentFiles.every((document) => document.status === 'APPROVED')).toBe(true);
  });

  it('returns onboarding status, persists draft progress, and manages activation, deactivation plus soft delete', async () => {
    const accessToken = await loginAsAdmin(api);
    const uniqueSuffix = `${Date.now()}`.slice(-6);

    const createResponse = await api
      .post('/api/drivers/onboard')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        firstName: 'Draft',
        lastName: `Resume ${uniqueSuffix}`,
        email: `draft.${uniqueSuffix}@taxi.local`,
        phone: `0722${uniqueSuffix}`,
        cnp: `2980101${uniqueSuffix}`,
        address: 'Strada Draft 20, Iasi',
        licenseNumber: `DR${uniqueSuffix}`,
        licenseCategory: 'B',
        licenseExpiry: '2031-06-20',
        hiredAt: '2026-03-21',
      })
      .expect(201);

    const driverId = createResponse.body.data.id as string;
    const driverUserId = createResponse.body.data.userId as string;

    const onboardingStatusResponse = await api
      .get(`/api/drivers/${driverId}/onboarding-status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(onboardingStatusResponse.body.data.currentStep).toBe(2);
    expect(onboardingStatusResponse.body.data.resumeStep).toBe(2);
    expect(onboardingStatusResponse.body.data.documentsComplete).toBe(false);
    expect(onboardingStatusResponse.body.data.canActivate).toBe(false);

    const updatedDraftResponse = await api
      .patch(`/api/drivers/${driverId}/onboarding`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        phone: `0733${uniqueSuffix}`,
        address: 'Strada Draft Actualizata 25, Iasi',
        onboardingStep: 2,
      })
      .expect(200);

    expect(updatedDraftResponse.body.data.phone).toBe(`0733${uniqueSuffix}`);
    expect(updatedDraftResponse.body.data.address).toBe('Strada Draft Actualizata 25, Iasi');
    expect(updatedDraftResponse.body.data.onboardingStatus).toBe('PENDING_DOCUMENTS');

    const requiredDocuments = [
      ['IDENTITY_CARD', 'carte-identitate.pdf'],
      ['DRIVER_LICENSE', 'permis.pdf'],
      ['TAXI_AUTHORIZATION', 'autorizatie-taxi.pdf'],
      ['MEDICAL_CERTIFICATE', 'adeverinta-medicala.pdf'],
    ] as const;

    for (const [type, fileName] of requiredDocuments) {
      await api
        .post(`/api/drivers/${driverId}/documents`)
        .set('Authorization', `Bearer ${accessToken}`)
        .field('type', type)
        .field('issuedAt', '2026-03-21')
        .field('expiresAt', '2031-06-20')
        .attach('file', pdfFileBuffer, {
          filename: fileName,
          contentType: 'application/pdf',
        })
        .expect(201);
    }

    const advanceResponse = await api
      .patch(`/api/drivers/${driverId}/onboarding`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        onboardingStep: 3,
      })
      .expect(200);

    expect(advanceResponse.body.data.onboardingStatus).toBe('PENDING_VEHICLE');
    expect(advanceResponse.body.data.onboardingStep).toBe(3);

    const onboardingVehicle = await prismaClient.vehicle.create({
      data: {
        plateNumber: `CJ-${uniqueSuffix}`,
        brand: 'Toyota',
        model: 'Corolla',
        year: 2022,
        vin: `VINDRAFTX${uniqueSuffix}`,
        color: 'Alb',
        category: 'SEDAN',
        seats: 4,
        kmTotal: 24_000,
        itpExpiry: new Date('2027-06-20'),
        rcaExpiry: new Date('2027-06-20'),
        revizieExpiry: new Date('2026-10-20'),
        rovinietaExpiry: new Date('2026-12-20'),
        status: 'ACTIV',
      },
    });

    await api
      .post(`/api/drivers/${driverId}/vehicle`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        vehicleId: onboardingVehicle.id,
      })
      .expect(200);

    const activateResponse = await api
      .post(`/api/drivers/${driverId}/activate`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(activateResponse.body.data.onboardingStatus).toBe('APPROVED');
    expect(activateResponse.body.data.isActive).toBe(true);

    const deactivateResponse = await api
      .post(`/api/drivers/${driverId}/deactivate`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(deactivateResponse.body.data.isActive).toBe(false);
    expect(deactivateResponse.body.data.status).toBe('SUSPENDAT');

    const reactivateResponse = await api
      .post(`/api/drivers/${driverId}/activate`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(reactivateResponse.body.data.isActive).toBe(true);
    expect(reactivateResponse.body.data.onboardingStatus).toBe('APPROVED');

    const archiveResponse = await api
      .delete(`/api/drivers/${driverId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(archiveResponse.body.data.fullName).toMatch(/^\[ARHIVAT\]/);
    expect(archiveResponse.body.data.phone).toMatch(/^999/);
    expect(archiveResponse.body.data.isActive).toBe(false);
    expect(archiveResponse.body.data.status).toBe('SUSPENDAT');
    expect(archiveResponse.body.data.currentVehicleId).toBeUndefined();

    const archivedUser = await prismaClient.user.findUnique({
      where: { id: driverUserId },
      select: {
        email: true,
        isActive: true,
      },
    });

    expect(archivedUser?.isActive).toBe(false);
    expect(archivedUser?.email).toMatch(/^archived\+/);
  });

  it('rejects spoofed avatar uploads that do not match a supported binary signature', async () => {
    const accessToken = await loginAsAdmin(api);
    const driverId = '20000000-0000-0000-0000-000000000001';

    const response = await api
      .post(`/api/drivers/${driverId}/avatar`)
      .set('Authorization', `Bearer ${accessToken}`)
      .attach('file', svgPayloadBuffer, {
        filename: 'avatar.svg',
        contentType: 'image/png',
      })
      .expect(422);

    expect(response.body.code).toBe('UPLOAD_FILE_TYPE_UNSUPPORTED');
  });

  it('stores vehicle documents using the server-detected MIME type and serves them as attachments', async () => {
    const accessToken = await loginAsAdmin(api);
    const vehicleId = '10000000-0000-0000-0000-000000000001';

    const uploadResponse = await api
      .post(`/api/vehicles/${vehicleId}/documents`)
      .set('Authorization', `Bearer ${accessToken}`)
      .field('documentType', 'ITP')
      .field('issuedAt', '2026-03-20')
      .field('expiresAt', '2027-03-20')
      .field('notes', 'Scan ITP încărcat pentru test')
      .attach('file', pdfFileBuffer, {
        filename: 'itp-scan.png',
        contentType: 'image/png',
      })
      .expect(201);

    const uploadedDocument = (
      uploadResponse.body.data.documents as Array<{ id: string; fileName: string; mimeType?: string }>
    ).find((entry) => entry.fileName === 'itp-scan.pdf');

    expect(uploadedDocument).toBeDefined();
    expect(uploadedDocument?.mimeType).toBe('application/pdf');

    const downloadResponse = await api
      .get(`/api/vehicles/${vehicleId}/documents/${uploadedDocument!.id}/file`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(downloadResponse.headers['content-disposition']).toBe('attachment; filename="itp-scan.pdf"');
    expect(downloadResponse.headers['x-content-type-options']).toBe('nosniff');
    expect(downloadResponse.headers['content-type']).toBe('application/pdf');
  });

  it('rejects Stripe webhooks with invalid signatures', async () => {
    const payload = JSON.stringify({
      id: 'evt_invalid_signature',
      object: 'event',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_invalid_signature',
          object: 'payment_intent',
          amount: 9800,
          amount_received: 9800,
          status: 'succeeded',
          metadata: {
            rideId: seededRideId,
          },
        },
      },
    });

    const response = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 'invalid-signature')
      .send(payload)
      .expect(400);

    expect(response.body.code).toBe('STRIPE_SIGNATURE_INVALID');
  });

  it('processes a valid Stripe webhook and synchronizes payment state', async () => {
    const succeededEventCreatedAt = 1_700_000_100;

    await resetPaymentForStripeWebhook(prismaClient);

    const payload = buildStripeWebhookPayload({
      eventId: 'evt_payment_succeeded',
      eventType: 'payment_intent.succeeded',
      paymentIntentId: 'pi_payment_succeeded',
      status: 'succeeded',
      created: succeededEventCreatedAt,
    });

    const response = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(payload))
      .send(payload)
      .expect(200);

    expect(response.body.data.eventType).toBe('payment_intent.succeeded');
    expect(response.body.data.applied).toBe(true);

    const payment = await prismaClient.payment.findUnique({
      where: {
        rideId: seededRideId,
      },
    });

    expect(payment?.status).toBe('COMPLETED');
    expect(payment?.stripePaymentId).toBe('pi_payment_succeeded');
    expect(payment?.stripeStatus).toBe('succeeded');
    expect(payment?.stripeLastEventId).toBe('evt_payment_succeeded');
    expect(payment?.stripeLastEventType).toBe('payment_intent.succeeded');
    expect(payment?.stripeLastEventCreatedAt?.toISOString()).toBe(new Date(succeededEventCreatedAt * 1000).toISOString());
    expect(payment?.invoiceNumber).toEqual(expect.any(String));
    expect(payment?.paidAt).not.toBeNull();
    expect(payment?.paidAt?.toISOString()).toBe(new Date(succeededEventCreatedAt * 1000).toISOString());
  });

  it('ignores duplicate Stripe webhook events by event id', async () => {
    await resetPaymentForStripeWebhook(prismaClient);

    const payload = buildStripeWebhookPayload({
      eventId: 'evt_payment_duplicate',
      eventType: 'payment_intent.succeeded',
      paymentIntentId: 'pi_payment_duplicate',
      status: 'succeeded',
      created: 1_700_000_200,
    });

    const firstResponse = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(payload))
      .send(payload)
      .expect(200);

    const secondResponse = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(payload))
      .send(payload)
      .expect(200);

    expect(firstResponse.body.data.applied).toBe(true);
    expect(secondResponse.body.data.applied).toBe(false);
    expect(secondResponse.body.data.ignoredReason).toBe('duplicate_event');

    const payment = await prismaClient.payment.findUnique({
      where: {
        rideId: seededRideId,
      },
    });

    expect(payment?.status).toBe('COMPLETED');
    expect(payment?.stripeLastEventId).toBe('evt_payment_duplicate');
    expect(payment?.stripeLastEventType).toBe('payment_intent.succeeded');
  });

  it('ignores stale Stripe failure events after a newer succeeded event', async () => {
    const staleSuccessCreatedAt = 1_700_000_300;

    await resetPaymentForStripeWebhook(prismaClient);

    const successPayload = buildStripeWebhookPayload({
      eventId: 'evt_payment_succeeded_newer',
      eventType: 'payment_intent.succeeded',
      paymentIntentId: 'pi_payment_out_of_order',
      status: 'succeeded',
      created: staleSuccessCreatedAt,
    });

    const successResponse = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(successPayload))
      .send(successPayload)
      .expect(200);

    expect(successResponse.body.data.applied).toBe(true);

    const paymentAfterSuccess = await prismaClient.payment.findUnique({
      where: {
        rideId: seededRideId,
      },
    });

    const staleFailurePayload = buildStripeWebhookPayload({
      eventId: 'evt_payment_failed_older',
      eventType: 'payment_intent.payment_failed',
      paymentIntentId: 'pi_payment_out_of_order',
      status: 'requires_payment_method',
      amountReceived: 0,
      created: 1_700_000_100,
    });

    const staleFailureResponse = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(staleFailurePayload))
      .send(staleFailurePayload)
      .expect(200);

    expect(staleFailureResponse.body.data.applied).toBe(false);
    expect(staleFailureResponse.body.data.ignoredReason).toBe('stale_event');

    const payment = await prismaClient.payment.findUnique({
      where: {
        rideId: seededRideId,
      },
    });

    expect(payment?.status).toBe('COMPLETED');
    expect(payment?.stripeLastEventId).toBe('evt_payment_succeeded_newer');
    expect(payment?.stripeLastEventType).toBe('payment_intent.succeeded');
    expect(payment?.invoiceNumber).toBe(paymentAfterSuccess?.invoiceNumber ?? null);
    expect(payment?.paidAt?.toISOString()).toBe(paymentAfterSuccess?.paidAt?.toISOString());
  });

  it('ignores regressive Stripe failure events after payment completion', async () => {
    const successCreatedAt = 1_700_000_400;

    await resetPaymentForStripeWebhook(prismaClient);

    const successPayload = buildStripeWebhookPayload({
      eventId: 'evt_payment_succeeded_completed',
      eventType: 'payment_intent.succeeded',
      paymentIntentId: 'pi_payment_regressive',
      status: 'succeeded',
      created: successCreatedAt,
    });

    const successResponse = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(successPayload))
      .send(successPayload)
      .expect(200);

    expect(successResponse.body.data.applied).toBe(true);

    const paymentAfterSuccess = await prismaClient.payment.findUnique({
      where: {
        rideId: seededRideId,
      },
    });

    const regressiveFailurePayload = buildStripeWebhookPayload({
      eventId: 'evt_payment_failed_regressive',
      eventType: 'payment_intent.payment_failed',
      paymentIntentId: 'pi_payment_regressive',
      status: 'requires_payment_method',
      amountReceived: 0,
      created: 1_700_000_500,
    });

    const regressiveFailureResponse = await api
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', createStripeWebhookSignature(regressiveFailurePayload))
      .send(regressiveFailurePayload)
      .expect(200);

    expect(regressiveFailureResponse.body.data.applied).toBe(false);
    expect(regressiveFailureResponse.body.data.ignoredReason).toBe('regressive_state');

    const payment = await prismaClient.payment.findUnique({
      where: {
        rideId: seededRideId,
      },
    });

    expect(payment?.status).toBe('COMPLETED');
    expect(payment?.stripeLastEventId).toBe('evt_payment_succeeded_completed');
    expect(payment?.stripeLastEventType).toBe('payment_intent.succeeded');
    expect(payment?.stripeLastEventCreatedAt?.toISOString()).toBe(
      paymentAfterSuccess?.stripeLastEventCreatedAt?.toISOString()
    );
    expect(payment?.invoiceNumber).toBe(paymentAfterSuccess?.invoiceNumber ?? null);
    expect(payment?.paidAt?.toISOString()).toBe(paymentAfterSuccess?.paidAt?.toISOString());
  });

  it('creates a Stripe PaymentIntent for a completed ride and exposes payment details', async () => {
    const accessToken = await loginAsDispatcher(api);
    const { paymentsServiceTesting } = await import('@/modules/payments/payments.service');

    await prepareCompletedRideForPayment(prismaClient);

    paymentsServiceTesting.setStripeClient({
      paymentIntents: {
        create: async () => ({
          id: 'pi_created_for_completed_ride',
          client_secret: 'pi_created_for_completed_ride_secret_123',
          status: 'requires_payment_method',
        }),
      },
    } as unknown as Stripe);

    try {
      const createIntentResponse = await api
        .post('/api/payments/create-intent')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          rideId: seededRideId,
          receiptEmail: 'client@example.com',
        })
        .expect(200);

      expect(createIntentResponse.body.data.clientSecret).toBe('pi_created_for_completed_ride_secret_123');

      const paymentResponse = await api
        .get(`/api/payments/${seededRideId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(paymentResponse.body.data.status).toBe('PENDING');
      expect(paymentResponse.body.data.stripePaymentIntentId).toBe('pi_created_for_completed_ride');
      expect(paymentResponse.body.data.stripeClientSecret).toBe('pi_created_for_completed_ride_secret_123');

      const payment = await prismaClient.payment.findUnique({
        where: {
          rideId: seededRideId,
        },
      });

      expect(payment?.stripePaymentIntentId).toBe('pi_created_for_completed_ride');
      expect(payment?.stripeClientSecret).toBe('pi_created_for_completed_ride_secret_123');
      expect(payment?.status).toBe('PENDING');
    } finally {
      paymentsServiceTesting.setStripeClient(null);
    }
  });

  it('refunds a completed Stripe payment and records the audit trail', async () => {
    const accessToken = await loginAsAdmin(api);
    const { paymentsServiceTesting } = await import('@/modules/payments/payments.service');

    await prepareCompletedStripePayment(prismaClient);

    paymentsServiceTesting.setStripeClient({
      refunds: {
        create: async () => ({
          id: 're_completed_payment_refund',
        }),
      },
    } as unknown as Stripe);

    try {
      const refundResponse = await api
        .post(`/api/payments/${seededRideId}/refund`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          reason: 'Clientul a solicitat rambursarea',
        })
        .expect(200);

      expect(refundResponse.body.data.refundId).toBe('re_completed_payment_refund');

      const [payment, auditLog] = await Promise.all([
        prismaClient.payment.findUnique({
          where: {
            rideId: seededRideId,
          },
        }),
        prismaClient.auditLog.findFirst({
          where: {
            action: 'PAYMENT_REFUNDED',
            entityType: 'Payment',
          },
          orderBy: {
            createdAt: 'desc',
          },
        }),
      ]);

      expect(payment?.status).toBe('REFUNDED');
      expect(payment?.stripeRefundId).toBe('re_completed_payment_refund');
      expect(payment?.refundReason).toBe('Clientul a solicitat rambursarea');
      expect(payment?.refundedAt).not.toBeNull();
      expect(auditLog?.entityId).toBe(payment?.id);
    } finally {
      paymentsServiceTesting.setStripeClient(null);
    }
  });

  it('serves public tracking state over HTTP and Socket.IO and stores ride ratings for completed rides', async () => {
    const dispatcherAccessToken = await loginAsDispatcher(api);
    const driverAccessToken = await loginAsDriverByEmail(api, 'victor@taxi.local');
    const socketServer = await startSocketTestServer();
    const { io } = await import('socket.io-client');
    const trackedRideId = '30000000-0000-0000-0000-000000009999';

    await prismaClient.ride.create({
      data: {
        id: trackedRideId,
        driverId: seededDriver3Id,
        vehicleId: '10000000-0000-0000-0000-000000000003',
        dispatcherId: seededDispatcherUserId,
        pickupAddress: 'Piața Unirii 4, Iași',
        dropoffAddress: 'Aeroport Iași, Iași',
        pickupLat: 47.1662,
        pickupLng: 27.5798,
        dropoffLat: 47.1785,
        dropoffLng: 27.6206,
        distanceKm: 8.4,
        durationMin: 17,
        price: 52,
        status: 'IN_PROGRESS',
        organizationId: '00000000-0000-0000-0000-000000000010',
        assignedAt: new Date(),
        startedAt: new Date(),
      },
    });

    const trackingLinkResponse = await api
      .get(`/api/rides/${trackedRideId}/tracking-link`)
      .set('Authorization', `Bearer ${dispatcherAccessToken}`)
      .set('Origin', 'http://localhost:5173')
      .expect(200);

    const trackingToken = trackingLinkResponse.body.data.token as string;

    expect(trackingLinkResponse.body.data.url).toBe(`http://localhost:5173/track/${trackingToken}`);

    const publicTrackingResponse = await api.get(`/api/tracking/${trackingToken}`).expect(200);

    expect(publicTrackingResponse.body.data.ride.id).toBe(trackedRideId);
    expect(publicTrackingResponse.body.data.ride.status).toBe('IN_PROGRESS');
    expect(publicTrackingResponse.body.data.driver.id).toBe(seededDriver3Id);

    const trackingSocket = io(`${socketServer.baseUrl}/tracking`, {
      autoConnect: false,
      transports: ['websocket'],
    });

    try {
      const joinedStatePromise = onceSocketEvent<{
        ride: { id: string };
      }>(trackingSocket, 'tracking:state');
      const connectedPromise = onceSocketEvent(trackingSocket, 'connect');
      trackingSocket.connect();
      await connectedPromise;

      const joinAck = await emitSocketAck<{ ok: boolean; error?: string }>(trackingSocket, 'join:tracking', {
        token: trackingToken,
      });
      expect(joinAck.ok).toBe(true);

      const joinedState = await joinedStatePromise;
      expect(joinedState.ride.id).toBe(trackedRideId);

      const liveLocationPromise = onceSocketEvent<{ rideId?: string; lat: number; lng: number }>(
        trackingSocket,
        'driver:location'
      );

      await api
        .post('/api/driver/location')
        .set('Authorization', `Bearer ${driverAccessToken}`)
        .send({
          lat: 47.17112,
          lng: 27.61231,
          heading: 95,
        })
        .expect(201);

      const liveLocation = await liveLocationPromise;
      expect(liveLocation.rideId).toBe(trackedRideId);
      expect(liveLocation.lat).toBeCloseTo(47.17112, 5);
      expect(liveLocation.lng).toBeCloseTo(27.61231, 5);

      const rideUpdatedPromise = onceSocketEvent<{ status: string }>(trackingSocket, 'ride:updated');

      await api
        .post(`/api/driver/rides/${trackedRideId}/complete`)
        .set('Authorization', `Bearer ${driverAccessToken}`)
        .expect(200);

      const updatedRide = await rideUpdatedPromise;
      expect(updatedRide.status).toBe('COMPLETED');
    } finally {
      trackingSocket.close();
      await socketServer.close();
    }

    await api.get(`/api/tracking/${trackingToken}`).expect(404);

    const ratingResponse = await api
      .post(`/api/rides/${trackedRideId}/rating`)
      .set('Authorization', `Bearer ${dispatcherAccessToken}`)
      .send({
        score: 5,
        comment: 'Cursă curată și predare la timp.',
      })
      .expect(201);

    expect(ratingResponse.body.data.score).toBe(5);
    expect(ratingResponse.body.data.driverId).toBe(seededDriver3Id);

    const [driverRatingsResponse, driverSummaryResponse, driverRecord] = await Promise.all([
      api
        .get(`/api/drivers/${seededDriver3Id}/ratings`)
        .set('Authorization', `Bearer ${dispatcherAccessToken}`)
        .expect(200),
      api
        .get(`/api/drivers/${seededDriver3Id}/rating-summary`)
        .set('Authorization', `Bearer ${dispatcherAccessToken}`)
        .expect(200),
      prismaClient.driver.findUnique({
        where: {
          id: seededDriver3Id,
        },
      }),
    ]);

    expect(driverRatingsResponse.body.data).toHaveLength(1);
    expect(driverSummaryResponse.body.data.totalRatings).toBe(1);
    expect(driverSummaryResponse.body.data.averageScore).toBe(5);
    expect(driverSummaryResponse.body.data.distribution.find((entry: { score: number }) => entry.score === 5)?.count).toBe(1);
    expect(Number(driverRecord?.ratingAvg ?? 0)).toBe(5);
  });

  it('serves ride chat history and persists new chat messages over Socket.IO', async () => {
    const accessToken = await loginAsDispatcher(api);
    const socketServer = await startSocketTestServer();
    const { io } = await import('socket.io-client');

    await prismaClient.chatMessage.create({
      data: {
        rideId: seededRideId,
        senderId: seededDispatcherUserId,
        content: 'Mesaj existent pentru istoric',
      },
    });

    const socket = io(`${socketServer.baseUrl}/chat`, {
      autoConnect: false,
      transports: ['websocket'],
      auth: {
        token: accessToken,
        rideId: seededRideId,
      },
    });

    try {
      const historyPromise = onceSocketEvent<Array<{ content: string }>>(socket, 'chat:history');
      socket.connect();

      const history = await historyPromise;
      expect(history.some((message) => message.content === 'Mesaj existent pentru istoric')).toBe(true);

      const inboundMessagePromise = onceSocketEvent<{
        senderId: string;
        content: string;
        rideId: string;
      }>(socket, 'chat:message');

      const acknowledgement = await emitSocketAck<{ ok: boolean; error?: string }>(
        socket,
        'chat:send',
        {
          content: 'Salut din integrare websocket',
        }
      );

      expect(acknowledgement.ok).toBe(true);

      const inboundMessage = await inboundMessagePromise;
      expect(inboundMessage.rideId).toBe(seededRideId);
      expect(inboundMessage.senderId).toBe(seededDispatcherUserId);
      expect(inboundMessage.content).toBe('Salut din integrare websocket');

      const persistedMessages = await prismaClient.chatMessage.findMany({
        where: {
          rideId: seededRideId,
        },
        orderBy: {
          createdAt: 'asc',
        },
      });

      expect(persistedMessages.at(-1)?.content).toBe('Salut din integrare websocket');
      expect(persistedMessages.at(-1)?.senderId).toBe(seededDispatcherUserId);
    } finally {
      socket.close();
      await socketServer.close();
    }
  });

  it('requires auth on the main Socket.IO namespace and prevents drivers from acting outside their identity', async () => {
    const accessToken = await loginAsDriver(api);
    const socketServer = await startSocketTestServer();
    const { io } = await import('socket.io-client');

    const unauthenticatedSocket = io(socketServer.baseUrl, {
      autoConnect: false,
      transports: ['websocket'],
    });

    try {
      const connectError = onceSocketEvent<Error>(unauthenticatedSocket, 'connect_error');
      unauthenticatedSocket.connect();
      const error = await connectError;
      expect(error.message).toContain('Missing access token');
    } finally {
      unauthenticatedSocket.close();
    }

    const driverSocket = io(socketServer.baseUrl, {
      autoConnect: false,
      transports: ['websocket'],
      auth: {
        token: accessToken,
      },
    });

    try {
      const connected = onceSocketEvent(driverSocket, 'connect');
      driverSocket.connect();
      await connected;

      const joinDispatchAck = await emitSocketAck<{ ok: boolean; error?: string }>(
        driverSocket,
        'dispatch:join',
        undefined
      );
      expect(joinDispatchAck.ok).toBe(false);

      const spoofLocationAck = await emitSocketAck<{ ok: boolean; error?: string }>(
        driverSocket,
        'driver:location-update',
        {
          driverId: '20000000-0000-0000-0000-000000000002',
          lat: 47.1585,
          lng: 27.6014,
        }
      );
      expect(spoofLocationAck.ok).toBe(false);

      const adminOnlyStatusAck = await emitSocketAck<{ ok: boolean; error?: string }>(
        driverSocket,
        'driver:status-change',
        {
          driverId: seededDriverId,
          status: 'SUSPENDAT',
        }
      );
      expect(adminOnlyStatusAck.ok).toBe(false);

      const ownStatusAck = await emitSocketAck<{ ok: boolean; error?: string }>(
        driverSocket,
        'driver:status-change',
        {
          driverId: seededDriverId,
          status: 'OFFLINE',
        }
      );
      expect(ownStatusAck.ok).toBe(true);

      const driverRecord = await prismaClient.driver.findUnique({
        where: {
          id: seededDriverId,
        },
      });
      expect(driverRecord?.userId).toBe(seededDriverUserId);
      expect(driverRecord?.status).toBe('OFFLINE');
    } finally {
      driverSocket.close();
      await socketServer.close();
    }
  });

  it('persists notifications and pushes them live over Socket.IO', async () => {
    const accessToken = await loginAsAdmin(api);
    const socketServer = await startSocketTestServer();
    const { io } = await import('socket.io-client');

    const socket = io(socketServer.baseUrl, {
      autoConnect: false,
      transports: ['websocket'],
      auth: {
        token: accessToken,
      },
    });

    try {
      const connected = onceSocketEvent(socket, 'connect');
      socket.connect();
      await connected;

      const subscribeAck = await emitSocketAck<{ ok: boolean; error?: string }>(
        socket,
        'notifications:subscribe',
        undefined
      );
      expect(subscribeAck.ok).toBe(true);

      const liveNotificationPromise = onceSocketEvent<{
        userId: string;
        type: string;
        isRead: boolean;
        data?: {
          exportId?: string;
        };
      }>(socket, 'notification:new');

      const exportResponse = await api
        .post('/api/reports/export')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          format: 'PDF',
        })
        .expect(202);

      const exportJobId = exportResponse.body.data.jobId as string;
      const liveNotification = await liveNotificationPromise;

      expect(liveNotification.userId).toBe(seededAdminUserId);
      expect(liveNotification.type).toBe('report-export.completed');
      expect(liveNotification.isRead).toBe(false);
      expect(liveNotification.data?.exportId).toBe(exportJobId);

      const notificationsResponse = await waitFor(async () => {
        const response = await api
          .get('/api/notifications')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200);

        const notification = (response.body.data as Array<{
          userId: string;
          type: string;
          isRead: boolean;
          data?: { exportId?: string };
        }>).find(
          (candidate) =>
            candidate.type === 'report-export.completed' && candidate.data?.exportId === exportJobId
        );

        if (!notification) {
          throw new Error(`Notification for export ${exportJobId} is not visible yet`);
        }

        return {
          response,
          notification,
        };
      });

      expect(notificationsResponse.notification.userId).toBe(seededAdminUserId);
      expect(notificationsResponse.notification.isRead).toBe(false);

      const markAllReadResponse = await api
        .post('/api/notifications/read-all')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(markAllReadResponse.body.data.updatedCount).toBeGreaterThanOrEqual(1);

      const readNotificationsResponse = await api
        .get('/api/notifications')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      const readNotification = (readNotificationsResponse.body.data as Array<{
        type: string;
        isRead: boolean;
        data?: { exportId?: string };
      }>).find(
        (candidate) =>
          candidate.type === 'report-export.completed' && candidate.data?.exportId === exportJobId
      );

      expect(readNotification?.isRead).toBe(true);
    } finally {
      socket.close();
      await socketServer.close();
    }
  });

  it('stores and removes driver web push subscriptions through the driver app API', async () => {
    const accessToken = await loginAsDriver(api);
    const endpoint = 'https://fcm.googleapis.com/fcm/send/test-driver-subscription-1';

    const configResponse = await api
      .get('/api/driver/push/config')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(configResponse.body.data.enabled).toBe(true);
    expect(configResponse.body.data.publicKey).toBe(process.env.WEB_PUSH_VAPID_PUBLIC_KEY);

    const subscribeResponse = await api
      .post('/api/driver/push/subscriptions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        endpoint,
        expirationTime: null,
        keys: {
          p256dh: 'test-driver-p256dh-key',
          auth: 'test-driver-auth-key',
        },
      })
      .expect(201);

    expect(subscribeResponse.body.data.endpoint).toBe(endpoint);

    const storedSubscription = await prismaClient.pushSubscription.findUnique({
      where: {
        endpoint,
      },
    });

    expect(storedSubscription?.userId).toBe(seededDriverUserId);
    expect(storedSubscription?.p256dh).toBe('test-driver-p256dh-key');

    const deleteResponse = await api
      .delete('/api/driver/push/subscriptions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        endpoint,
      })
      .expect(200);

    expect(deleteResponse.body.data.deletedCount).toBe(1);

    const deletedSubscription = await prismaClient.pushSubscription.findUnique({
      where: {
        endpoint,
      },
    });

    expect(deletedSubscription).toBeNull();
  });

  it('stores buffered driver GPS locations in batch order and refreshes the last known driver position', async () => {
    const accessToken = await loginAsDriver(api);
    const firstTimestamp = '2026-03-23T10:00:05.000Z';
    const secondTimestamp = '2026-03-23T10:00:15.000Z';
    const thirdTimestamp = '2026-03-23T10:00:25.000Z';

    const response = await api
      .post('/api/driver/location/batch')
      .set('Authorization', `Bearer ${accessToken}`)
      .send([
        {
          lat: 47.1671,
          lng: 27.6001,
          heading: 180,
          speedKmh: 24,
          accuracyM: 6,
          timestamp: secondTimestamp,
        },
        {
          lat: 47.1659,
          lng: 27.5988,
          heading: 175,
          speedKmh: 18,
          accuracyM: 8,
          timestamp: firstTimestamp,
        },
        {
          lat: 47.1684,
          lng: 27.6019,
          heading: 190,
          speedKmh: 31,
          accuracyM: 5,
          timestamp: thirdTimestamp,
        },
      ])
      .expect(201);

    expect(response.body.data.processedCount).toBe(3);

    const storedLocations = await prismaClient.driverLocation.findMany({
      where: {
        driverId: seededDriverId,
        recordedAt: {
          gte: new Date(firstTimestamp),
          lte: new Date(thirdTimestamp),
        },
      },
      orderBy: {
        recordedAt: 'asc',
      },
    });

    expect(storedLocations).toHaveLength(3);
    expect(storedLocations.map((location) => location.recordedAt.toISOString())).toEqual([
      firstTimestamp,
      secondTimestamp,
      thirdTimestamp,
    ]);
    expect(storedLocations.every((location) => location.source === 'OFFLINE_BUFFER')).toBe(true);
    expect(storedLocations.every((location) => location.syncedAt instanceof Date)).toBe(true);

    const driver = await prismaClient.driver.findUnique({
      where: {
        id: seededDriverId,
      },
    });

    expect(driver?.lastLat?.toNumber()).toBeCloseTo(47.1684, 8);
    expect(driver?.lastLng?.toNumber()).toBeCloseTo(27.6019, 8);
    expect(driver?.lastSeenAt?.toISOString()).toEqual(expect.any(String));
  });

  it('lets the assigned driver accept a ride offer from the driver app API', async () => {
    const [adminAccessToken, driverAccessToken] = await Promise.all([loginAsAdmin(api), loginAsDriver(api)]);

    await prismaClient.driver.updateMany({
      data: {
        status: 'OFFLINE',
      },
    });
    await prismaClient.ride.updateMany({
      where: {
        driverId: {
          in: [seededDriverId, seededDriver4Id],
        },
        status: {
          in: ['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'],
        },
      },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });
    const rideId = await createPendingRide(api, adminAccessToken);

    await prismaClient.driver.update({
      where: {
        id: seededDriverId,
      },
      data: {
        status: 'DISPONIBIL',
      },
    });

    await api
      .post(`/api/rides/${rideId}/assign`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        driverId: seededDriverId,
      })
      .expect(200);

    const activeRideResponse = await waitFor(async () => {
      const response = await api
        .get('/api/driver/active-ride')
        .set('Authorization', `Bearer ${driverAccessToken}`)
        .expect(200);

      if (response.body.data.ride?.id !== rideId || response.body.data.ride?.status !== 'ASSIGNED') {
        throw new Error('Ride offer is not visible to the driver yet');
      }

      return response;
    });

    expect(activeRideResponse.body.data.offerExpiresAt).toEqual(expect.any(String));

    await api
      .post(`/api/driver/rides/${rideId}/accept`)
      .set('Authorization', `Bearer ${driverAccessToken}`)
      .expect(200);

    const acceptedRide = await waitFor(async () => {
      const ride = await prismaClient.ride.findUnique({
        where: {
          id: rideId,
        },
      });

      if (ride?.status !== 'DRIVER_ON_WAY') {
        throw new Error('Ride was not moved to DRIVER_ON_WAY yet');
      }

      return ride;
    });

    expect(acceptedRide?.driverId).toBe(seededDriverId);

    const updatedDriver = await waitFor(async () => {
      const driver = await prismaClient.driver.findUnique({
        where: {
          id: seededDriverId,
        },
      });

      if (driver?.status !== 'DRIVER_ON_WAY') {
        throw new Error('Driver was not moved to DRIVER_ON_WAY yet');
      }

      return driver;
    });

    expect(updatedDriver?.status).toBe('DRIVER_ON_WAY');
  });

  it('reassigns the ride offer to the next available driver after the timeout expires', async () => {
    const [adminAccessToken, firstDriverAccessToken, secondDriverAccessToken] = await Promise.all([
      loginAsAdmin(api),
      loginAsDriver(api),
      loginAsDriverByEmail(api, 'ioana.munteanu@taxi.local'),
    ]);

    await prismaClient.driver.updateMany({
      data: {
        status: 'OFFLINE',
      },
    });
    await prismaClient.ride.updateMany({
      where: {
        driverId: {
          in: [seededDriverId, seededDriver4Id],
        },
        status: {
          in: ['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'],
        },
      },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });
    const rideId = await createPendingRide(api, adminAccessToken);

    await prismaClient.driver.updateMany({
      where: {
        id: {
          in: [seededDriverId, seededDriver4Id],
        },
      },
      data: {
        status: 'DISPONIBIL',
      },
    });

    await api
      .post(`/api/rides/${rideId}/assign`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        driverId: seededDriverId,
      })
      .expect(200);

    await waitFor(async () => {
      const driver = await prismaClient.driver.findUnique({
        where: {
          id: seededDriverId,
        },
      });

      if (driver?.status !== 'PENDING_RESPONSE') {
        throw new Error('First driver has not received the pending offer yet');
      }

      return driver;
    });

    const reassignedRide = await waitFor(async () => {
      const ride = await prismaClient.ride.findUnique({
        where: {
          id: rideId,
        },
      });

      if (ride?.driverId !== seededDriver4Id || ride.status !== 'ASSIGNED') {
        throw new Error('Ride has not been reassigned yet');
      }

      return ride;
    }, 40, 100);

    expect(reassignedRide?.driverId).toBe(seededDriver4Id);

    const [firstDriver, secondDriver] = await Promise.all([
      waitFor(async () => {
        const driver = await prismaClient.driver.findUnique({
          where: {
            id: seededDriverId,
          },
        });

        if (driver?.status !== 'DISPONIBIL') {
          throw new Error('First driver was not released back to DISPONIBIL');
        }

        return driver;
      }),
      waitFor(async () => {
        const driver = await prismaClient.driver.findUnique({
          where: {
            id: seededDriver4Id,
          },
        });

        if (driver?.status !== 'PENDING_RESPONSE') {
          throw new Error('Second driver did not receive the pending offer');
        }

        return driver;
      }),
    ]);

    expect(firstDriver?.status).toBe('DISPONIBIL');
    expect(secondDriver?.status).toBe('PENDING_RESPONSE');

    const [firstDriverRideResponse, secondDriverRideResponse] = await Promise.all([
      api.get('/api/driver/active-ride').set('Authorization', `Bearer ${firstDriverAccessToken}`).expect(200),
      api.get('/api/driver/active-ride').set('Authorization', `Bearer ${secondDriverAccessToken}`).expect(200),
    ]);

    expect(firstDriverRideResponse.body.data.ride).toBeNull();
    expect(secondDriverRideResponse.body.data.ride?.id).toBe(rideId);
    expect(secondDriverRideResponse.body.data.ride?.status).toBe('ASSIGNED');

    await prismaClient.ride.update({
      where: {
        id: rideId,
      },
      data: {
        status: 'CANCELLED',
        cancelReason: 'DISPATCHER_DECISION',
      },
    });
  });

  it('persists ride outbox events and applies assignment/completion side effects via the outbox worker', async () => {
    const accessToken = await loginAsDispatcher(api);

    await prismaClient.driver.updateMany({
      data: {
        status: 'OFFLINE',
      },
    });

    await prismaClient.driver.update({
      where: {
        id: seededDriver4Id,
      },
      data: {
        status: 'DISPONIBIL',
      },
    });

    const createResponse = await api
      .post('/api/rides')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        pickupAddress: 'Bd. Ștefan cel Mare 10, Iași',
        dropoffAddress: 'Strada Sărărie 12, Iași',
        paymentMethod: 'CASH',
      })
      .expect(201);

    const rideId = createResponse.body.data.id as string;
    const rideDistanceKm = createResponse.body.data.distanceKm as number;

    expect(createResponse.body.data.status).toBe('ASSIGNED');
    expect(createResponse.body.data.driverId).toBe(seededDriver4Id);

    await waitForOutboxEvent(prismaClient, {
      aggregateType: 'ride',
      aggregateId: rideId,
      eventType: 'ride.assignment-requested',
    });

    await waitForOutboxEvent(prismaClient, {
      aggregateType: 'ride',
      aggregateId: rideId,
      eventType: 'ride.assigned',
    });

    const assignedDriver = await waitFor(async () => {
      const driver = await prismaClient.driver.findUnique({
        where: {
          id: seededDriver4Id,
        },
      });

      if (driver?.status !== 'PENDING_RESPONSE') {
        throw new Error(`Driver ${seededDriver4Id} has not received the pending offer yet`);
      }

      return driver;
    });

    const vehicleId = assignedDriver.currentVehicleId;
    expect(vehicleId).toEqual(expect.any(String));

    const vehicleBeforeCompletion = await prismaClient.vehicle.findUnique({
      where: {
        id: vehicleId!,
      },
    });

    await api
      .put(`/api/rides/${rideId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        status: 'DRIVER_ON_WAY',
      })
      .expect(200);

    await api
      .put(`/api/rides/${rideId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        status: 'IN_PROGRESS',
      })
      .expect(200);

    await api
      .put(`/api/rides/${rideId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        status: 'COMPLETED',
      })
      .expect(200);

    await waitForOutboxEvent(prismaClient, {
      aggregateType: 'ride',
      aggregateId: rideId,
      eventType: 'ride.completed',
    });

    const [payment, completedDriver, completedVehicle, rideEvents] = await Promise.all([
      prismaClient.payment.findUnique({
        where: {
          rideId,
        },
      }),
      prismaClient.driver.findUnique({
        where: {
          id: seededDriver4Id,
        },
      }),
      prismaClient.vehicle.findUnique({
        where: {
          id: vehicleId!,
        },
      }),
      prismaClient.outboxEvent.findMany({
        where: {
          aggregateType: 'ride',
          aggregateId: rideId,
        },
        orderBy: {
          createdAt: 'asc',
        },
      }),
    ]);

    expect(payment?.status).toBe('COMPLETED');
    expect(payment?.method).toBe('CASH');
    expect(payment?.paidAt).toEqual(expect.any(Date));
    expect(Number(payment?.amount ?? 0)).toBe(createResponse.body.data.price);
    expect(completedDriver?.status).toBe('DISPONIBIL');
    expect(completedDriver?.totalRides).toBe(assignedDriver.totalRides + 1);
    expect(Number(completedDriver?.totalKm ?? 0)).toBeCloseTo(Number(assignedDriver.totalKm) + rideDistanceKm, 3);
    expect(completedVehicle?.kmTotal).toBe((vehicleBeforeCompletion?.kmTotal ?? 0) + Math.round(rideDistanceKm));
    expect(rideEvents.map((event) => event.eventType)).toEqual([
      'ride.assignment-requested',
      'ride.assigned',
      'ride.en_route',
      'ride.started',
      'ride.completed',
    ]);
    expect(rideEvents.every((event) => event.publishedAt !== null)).toBe(true);
  });

  it('requests a report export, persists the job and emits outbox events across the flow', async () => {
    const accessToken = await loginAsAdmin(api);

    const exportResponse = await api
      .post('/api/reports/export')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        format: 'PDF',
      })
      .expect(202);

    const jobId = exportResponse.body.data.jobId as string;
    expect(jobId).toEqual(expect.any(String));
    expect(exportResponse.body.data.format).toBe('PDF');

    const pendingRecord = await prismaClient.reportExport.findUnique({
      where: { id: jobId },
    });
    expect(pendingRecord?.status).toBe('PENDING');

    const completedStatus = await waitFor(async () => {
      const statusResponse = await api
        .get(`/api/reports/export/${jobId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      if (statusResponse.body.data.status !== 'COMPLETED') {
        throw new Error(`Export ${jobId} not completed yet`);
      }

      return statusResponse.body.data as {
        jobId: string;
        format: 'PDF';
        status: 'COMPLETED';
        downloadUrl: string;
      };
    });

    expect(completedStatus.jobId).toBe(jobId);
    expect(completedStatus.format).toBe('PDF');
    expect(completedStatus.downloadUrl).toBe(`/exports/${jobId}.pdf`);

    await api.get(completedStatus.downloadUrl).expect(401);

    const downloadResponse = await api
      .get(completedStatus.downloadUrl)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(downloadResponse.headers['content-type']).toContain('application/pdf');
    expect(downloadResponse.body).toBeInstanceOf(Buffer);
    expect(downloadResponse.body.length).toBeGreaterThan(0);

    const persistedExport = await prismaClient.reportExport.findUnique({
      where: { id: jobId },
    });
    expect(persistedExport?.status).toBe('COMPLETED');
    expect(persistedExport?.downloadUrl).toBe(`/exports/${jobId}.pdf`);

    const exportEvents = await waitFor(async () => {
      const pendingEvents = await prismaClient.outboxEvent.findMany({
        where: {
          aggregateType: 'report-export',
          aggregateId: jobId,
        },
        orderBy: {
          createdAt: 'asc',
        },
      });

      if (pendingEvents.length !== 3 || pendingEvents.some((event) => event.publishedAt === null)) {
        throw new Error(`Outbox events for report export ${jobId} are not fully published yet`);
      }

      return pendingEvents;
    });

    expect(exportEvents.map((event) => event.eventType)).toEqual([
      'report-export.requested',
      'report-export.processing',
      'report-export.completed',
    ]);
    expect(exportEvents.every((event) => event.publishedAt !== null)).toBe(true);
  });

  it('creates a pending ride when no driver is currently available', async () => {
    const accessToken = await loginAsDispatcher(api);

    await prismaClient.driver.updateMany({
      data: {
        status: 'OFFLINE',
      },
    });

    const response = await api
      .post('/api/rides')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        pickupAddress: 'Strada Palat 1, Iași',
        dropoffAddress: 'Bulevardul Independenței 10, Iași',
      })
      .expect(201);

    expect(response.body.data.status).toBe('PENDING');
    expect(response.body.data).not.toHaveProperty('driverId');
    expect(response.body.data).not.toHaveProperty('assignedAt');
  });
});

const loadSeed = async () => {
  const { seedDatabase } = await import('../../prisma/seed.ts');
  await seedDatabase();
};

const loadApp = async () => {
  const { createApp } = await import('@/config/app');
  return createApp();
};

const loadOutboxWorker = async () => {
  const { startOutboxWorker } = await import('@/jobs/workers/outbox.worker');
  return startOutboxWorker();
};

const loadRideOfferWorker = async () => {
  const { startRideOfferWorker } = await import('@/jobs/workers/ride-offer.worker');
  return startRideOfferWorker();
};

const loadReportWorker = async () => {
  const { startReportWorker } = await import('@/jobs/workers/report.worker');
  return startReportWorker();
};

const loadRedis = async () => {
  const { getRedis } = await import('@/config/redis');
  const redis = getRedis();

  if (redis.status === 'wait') {
    await redis.connect();
  }

  return redis;
};

const loadPrisma = async () => {
  const { prisma } = await import('@/config/database');
  return prisma;
};

const startSocketTestServer = async () => {
  const [{ createApp }, { createSocketServer }] = await Promise.all([
    import('@/config/app'),
    import('@/websocket/socket'),
  ]);

  const socketApp = createApp();
  const httpServer = createServer(socketApp);
  createSocketServer(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const address = httpServer.address();

  if (!address || typeof address === 'string') {
    throw new Error('Could not determine test socket server address');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        httpServer.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      }),
  };
};

const loginAsAdmin = async (http: SuperTest<Test>) => {
  const loginResponse = await http.post('/api/auth/login').send({
    email: 'admin@taxi.local',
    password: 'admin12345',
  }).expect(200);

  return loginResponse.body.data.accessToken as string;
};

const loginAsSuperAdmin = async (http: SuperTest<Test>) => {
  const loginResponse = await http.post('/api/auth/login').send({
    email: 'superadmin@taxi.local',
    password: 'admin12345',
  }).expect(200);

  return loginResponse.body.data.accessToken as string;
};

const getCookieHeader = (response: { headers: { ['set-cookie']?: string[] } }, cookieName: string) =>
  response.headers['set-cookie']?.find((entry) => entry.startsWith(`${cookieName}=`))?.split(';')[0];

const loginAsDispatcher = async (http: SuperTest<Test>) => {
  const loginResponse = await http.post('/api/auth/login').send({
    email: 'dispatch@taxi.local',
    password: 'admin12345',
  }).expect(200);

  return loginResponse.body.data.accessToken as string;
};

const loginAsDriver = async (http: SuperTest<Test>) => {
  return loginAsDriverByEmail(http, 'mihai@taxi.local');
};

const loginAsDriverByEmail = async (http: SuperTest<Test>, email: string) => {
  const loginResponse = await http.post('/api/auth/login').send({
    email,
    password: 'admin12345',
  }).expect(200);

  return loginResponse.body.data.accessToken as string;
};

const createPendingRide = async (http: SuperTest<Test>, accessToken: string) => {
  const response = await http
    .post('/api/rides')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      pickupAddress: 'Bulevardul Stefan cel Mare 1, Iasi',
      dropoffAddress: 'Soseaua Nicolina 10, Iasi',
      notes: 'Ride created by integration tests',
    })
    .expect(201);

  expect(response.body.data.status).toBe('PENDING');

  return response.body.data.id as string;
};

const onceSocketEvent = <
  T,
  TSocket extends {
    once: (event: string, listener: (payload: any) => void) => void;
    off?: (event: string, listener: (payload: any) => void) => void;
  },
>(
  socket: TSocket,
  event: string
) =>
  new Promise<T>((resolve, reject) => {
    const cleanup = (eventListener: (payload: T) => void, errorListener: (payload: unknown) => void) => {
      clearTimeout(timeout);
      socket.off?.(event, eventListener);
      if (event !== 'connect_error') {
        socket.off?.('connect_error', errorListener);
      }
    };

    const handleEvent = (payload: T) => {
      cleanup(handleEvent, handleError);
      resolve(payload);
    };
    const handleError = (payload: unknown) => {
      cleanup(handleEvent, handleError);
      reject(payload instanceof Error ? payload : new Error('Socket connection failed'));
    };
    const timeout = setTimeout(() => {
      cleanup(handleEvent, handleError);
      reject(new Error(`Timed out waiting for socket event ${event}`));
    }, 4_000);

    socket.once(event, handleEvent);
    if (event !== 'connect_error') {
      socket.once('connect_error', handleError);
    }
  });

const emitSocketAck = <T>(
  socket: {
    emit: (
      event: string,
      payloadOrCallback: unknown,
      callback?: (response: T) => void
    ) => void;
  },
  event: string,
  payload: unknown
) =>
  new Promise<T>((resolve) => {
    if (payload === undefined) {
      socket.emit(event, (response: T) => resolve(response));
      return;
    }

    socket.emit(event, payload, (response) => resolve(response));
  });

const waitFor = async <T>(callback: () => Promise<T>, attempts = 20, delayMs = 100): Promise<T> => {
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await callback();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
};

const waitForOutboxEvent = async (
  prismaClient: Awaited<ReturnType<typeof loadPrisma>>,
  where: {
    aggregateType: string;
    aggregateId: string;
    eventType: string;
  },
  orderBy: {
    createdAt: 'asc' | 'desc';
  } = {
    createdAt: 'asc',
  }
) =>
  waitFor(async () => {
    const event = await prismaClient.outboxEvent.findFirst({
      where,
      orderBy,
    });

    if (!event?.publishedAt) {
      throw new Error(`Outbox event ${where.eventType} is not published yet`);
    }

    return event;
  });

const resetPaymentForStripeWebhook = async (prismaClient: Awaited<ReturnType<typeof loadPrisma>>, rideId = seededRideId) =>
  prismaClient.payment.upsert({
    where: {
      rideId,
    },
    update: {
      amount: 98,
      method: 'CARD',
      status: 'PENDING',
      stripePaymentId: null,
      stripeLastEventId: null,
      stripeLastEventType: null,
      stripeLastEventCreatedAt: null,
      stripeStatus: 'pending',
      invoiceNumber: null,
      paidAt: null,
    },
    create: {
      rideId,
      amount: 98,
      method: 'CARD',
      status: 'PENDING',
      stripePaymentId: null,
      stripeLastEventId: null,
      stripeLastEventType: null,
      stripeLastEventCreatedAt: null,
      stripeStatus: 'pending',
      invoiceNumber: null,
      paidAt: null,
    },
  });

const prepareCompletedRideForPayment = async (prismaClient: Awaited<ReturnType<typeof loadPrisma>>, rideId = seededRideId) => {
  await prismaClient.ride.update({
    where: {
      id: rideId,
    },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
      cancelReason: null,
      cancelledAt: null,
      cancelledBy: null,
      price: 54,
    },
  });

  await prismaClient.payment.upsert({
    where: {
      rideId,
    },
    update: {
      amount: 54,
      method: 'CARD',
      status: 'PENDING',
      stripePaymentId: null,
      stripePaymentIntentId: null,
      stripeClientSecret: null,
      stripePaymentMethodId: null,
      stripeRefundId: null,
      stripeLastEventId: null,
      stripeLastEventType: null,
      stripeLastEventCreatedAt: null,
      stripeStatus: 'pending',
      invoiceNumber: null,
      receiptUrl: null,
      receiptSentAt: null,
      failureReason: null,
      paidAt: null,
      refundedAt: null,
      refundReason: null,
    },
    create: {
      rideId,
      amount: 54,
      method: 'CARD',
      status: 'PENDING',
      stripePaymentId: null,
      stripePaymentIntentId: null,
      stripeClientSecret: null,
      stripePaymentMethodId: null,
      stripeRefundId: null,
      stripeLastEventId: null,
      stripeLastEventType: null,
      stripeLastEventCreatedAt: null,
      stripeStatus: 'pending',
      invoiceNumber: null,
      receiptUrl: null,
      receiptSentAt: null,
      failureReason: null,
      paidAt: null,
      refundedAt: null,
      refundReason: null,
    },
  });
};

const prepareCompletedStripePayment = async (prismaClient: Awaited<ReturnType<typeof loadPrisma>>, rideId = seededRideId) => {
  await prepareCompletedRideForPayment(prismaClient, rideId);

  await prismaClient.payment.update({
    where: {
      rideId,
    },
    data: {
      status: 'COMPLETED',
      stripePaymentId: 'pi_existing_completed_payment',
      stripePaymentIntentId: 'pi_existing_completed_payment',
      stripeClientSecret: 'pi_existing_completed_payment_secret',
      stripeStatus: 'succeeded',
      invoiceNumber: 'INV-TEST-REFUND',
      paidAt: new Date(),
    },
  });
};

const buildStripeWebhookPayload = ({
  eventId,
  eventType,
  paymentIntentId,
  status,
  created,
  rideId = seededRideId,
  amount = 9800,
  amountReceived = amount,
}: {
  eventId: string;
  eventType: 'payment_intent.succeeded' | 'payment_intent.payment_failed';
  paymentIntentId: string;
  status: string;
  created: number;
  rideId?: string;
  amount?: number;
  amountReceived?: number;
}) =>
  JSON.stringify({
    id: eventId,
    object: 'event',
    type: eventType,
    created,
    data: {
      object: {
        id: paymentIntentId,
        object: 'payment_intent',
        amount,
        amount_received: amountReceived,
        status,
        metadata: {
          rideId,
        },
      },
    },
  });

const createStripeWebhookSignature = (payload: string) =>
  Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_WEBHOOK_SECRET!,
  });

const ensurePostgresReady = async (connectionString: string) => {
  let lastError: unknown;

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const pgClient = new Client({ connectionString });

    try {
      await pgClient.connect();
      await pgClient.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
      await pgClient.end();
      return;
    } catch (error) {
      lastError = error;
      try {
        await pgClient.end();
      } catch {
        // Ignore cleanup errors while retrying readiness.
      }

      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  throw lastError;
};

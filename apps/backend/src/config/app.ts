import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { healthService } from '@/health/health.service';
import { captureException } from '@/monitoring/sentry';
import { guardMetricsEndpoint, metricsHandler, metricsMiddleware } from '@/monitoring/metrics';
import { requirePlan } from '@/middleware/plan-guard.middleware';
import { apiRateLimiter } from '@/middleware/rate-limit.middleware';
import { tenantMiddleware } from '@/middleware/tenant.middleware';
import { mapConfigController } from '@/modules/app-config/presentation/map-config.controller';
import { auditRouter } from '@/modules/audit/audit.routes';
import { authRouter } from '@/modules/auth/auth.routes';
import { authenticate } from '@/modules/auth/auth.middleware';
import { requireRoles } from '@/modules/auth/rbac.middleware';
import { billingRouter } from '@/modules/billing/billing.routes';
import { clientRouter } from '@/modules/client/client.routes';
import { dispatchRouter } from '@/modules/dispatch/dispatch.routes';
import { driverAppRouter } from '@/modules/driver-app/driver-app.routes';
import { driversRouter } from '@/modules/drivers/drivers.routes';
import { fleetRouter } from '@/modules/fleet/fleet.routes';
import { notificationsRouter } from '@/modules/notifications/notifications.routes';
import { organizationsRouter } from '@/modules/organizations/organizations.routes';
import { paymentsController } from '@/modules/payments/payments.controller';
import { paymentsRouter } from '@/modules/payments/payments.routes';
import { reportsController } from '@/modules/reports/presentation/reports.controller';
import { reportsRouter } from '@/modules/reports/reports.routes';
import { ridesRouter } from '@/modules/rides/rides.routes';
import { trackingRouter } from '@/modules/tracking/tracking.routes';
import { shiftsRouter } from '@/modules/shifts/shifts.routes';
import { superAdminRouter } from '@/modules/super-admin/super-admin.routes';
import { tenantController } from '@/modules/tenant/presentation/tenant.controller';
import { tenantRouter } from '@/modules/tenant/tenant.routes';
import { DomainError } from '@/shared/domain/domain.error';
import { runWithRequestContext } from '@/shared/request-context';
import { logger, morganStream } from '@/utils/logger';

export const createApp = () => {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  const isSecureRequest = (request: express.Request) => {
    const forwardedProto = request.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();

    return request.secure || forwardedProto === 'https';
  };

  app.use((request, _response, next) =>
    runWithRequestContext(
      {
        ipAddress: request.ip,
        userAgent: request.get('user-agent') ?? undefined,
      },
      () => next()
    )
  );

  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin: string) => origin.trim()),
      credentials: true,
    })
  );
  app.use(apiRateLimiter);
  app.use(tenantMiddleware);

  app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), paymentsController.webhook);
  app.use(
    helmet({
      strictTransportSecurity: false,
    })
  );
  app.use((request, response, next) => {
    if (env.NODE_ENV === 'production' && isSecureRequest(request)) {
      response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    next();
  });
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(morgan('combined', { stream: morganStream }));
  app.use(metricsMiddleware);

  app.get('/health', async (_request, response) => {
    response.json({ data: await healthService.checkLiveness() });
  });

  app.get('/health/live', async (_request, response) => {
    response.json({ data: await healthService.checkLiveness() });
  });

  app.get('/health/ready', async (_request, response) => {
    response.json({ data: await healthService.checkReadiness() });
  });

  app.get('/health/detailed', async (_request, response) => {
    response.json({ data: await healthService.getDetailedHealth() });
  });
  app.get('/metrics', guardMetricsEndpoint, metricsHandler);

  app.get('/api/map-config', mapConfigController.get);
  app.use('/api/auth', authRouter);
  app.use('/api/client', clientRouter);
  app.use('/api/tracking', trackingRouter);
  app.use('/api/notifications', authenticate, notificationsRouter);
  app.use('/api/driver', authenticate, requireRoles('DRIVER'), driverAppRouter);
  app.get(
    '/exports/:fileName',
    authenticate,
    requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER', 'FLEET_MANAGER'),
    requirePlan('PRO', 'ENTERPRISE'),
    reportsController.downloadExport
  );
  app.get(
    '/api/dashboard/summary',
    authenticate,
    requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER', 'FLEET_MANAGER', 'READ_ONLY'),
    reportsController.dashboard
  );
  app.use('/api/dispatch', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER'), dispatchRouter);
  app.use('/api/vehicles', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER', 'FLEET_MANAGER'), fleetRouter);
  app.use('/api/drivers', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER', 'FLEET_MANAGER'), driversRouter);
  app.use('/api/rides', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER'), ridesRouter);
  app.use('/api/payments', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER'), paymentsRouter);
  app.use(
    '/api/reports',
    authenticate,
    requireRoles('SUPER_ADMIN', 'ADMIN', 'DISPATCHER', 'FLEET_MANAGER', 'READ_ONLY'),
    requirePlan('PRO', 'ENTERPRISE'),
    reportsRouter
  );
  app.use(
    '/api/shifts',
    authenticate,
    requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER', 'READ_ONLY'),
    shiftsRouter
  );
  app.use('/api/audit-logs', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN'), auditRouter);
  app.use('/api/billing', authenticate, billingRouter);
  // Read-only branding for every signed-in staff member (dispatchers included); registered before
  // the admin-only tenant routes so it is matched first.
  app.get('/api/tenant/branding', authenticate, tenantController.getBranding);
  app.use('/api/tenant', authenticate, requireRoles('SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN'), tenantRouter);
  app.use('/api/organizations', authenticate, requireRoles('SUPER_ADMIN'), organizationsRouter);
  app.use('/api/super-admin', authenticate, requireRoles('SUPER_ADMIN'), superAdminRouter);

  app.use((request, response) => {
    response.status(404).json({
      message: `Route not found: ${request.method} ${request.originalUrl}`,
    });
  });

  app.use((error: Error, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    if (
      error instanceof ZodError ||
      (error.name === 'ZodError' && typeof (error as ZodError).flatten === 'function')
    ) {
      const validationError = error as ZodError;
      response.status(400).json({
        message: 'Payload validation failed',
        issues: validationError.flatten(),
      });
      return;
    }

    if (error instanceof DomainError) {
      response.status(error.statusCode).json({
        code: error.code,
        message: error.message,
      });
      return;
    }

    logger.error('Unhandled request error', {
      message: error.message,
      stack: error.stack,
      method: _request.method,
      path: _request.path,
    });
    captureException(error, { request: _request });

    response.status(500).json({
      message: 'Internal server error',
    });
  });

  return app;
};

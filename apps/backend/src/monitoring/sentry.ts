import type { Request } from 'express';
import * as Sentry from '@sentry/node';
import { env } from '@/config/env';
import { getRequestContext } from '@/shared/request-context';
import { logger } from '@/utils/logger';

type CaptureContext = {
  request?: Request;
  extra?: Record<string, unknown>;
};

let initialized = false;

const getRouteLabel = (request: Request) => {
  const routePath = request.route?.path;

  if (typeof routePath === 'string') {
    return `${request.baseUrl}${routePath === '/' ? '' : routePath}` || '/';
  }

  return request.baseUrl || request.path || 'unmatched';
};

const applyRequestScope = (scope: Sentry.Scope, request: Request) => {
  const requestContext = getRequestContext();

  scope.setTag('http.method', request.method);
  scope.setTag('http.route', getRouteLabel(request));
  scope.setTag('http.path', request.path);

  if (requestContext?.organizationId) {
    scope.setTag('organization.id', requestContext.organizationId);
  }

  if (requestContext?.organizationSlug) {
    scope.setTag('organization.slug', requestContext.organizationSlug);
  }

  if (requestContext?.organizationPlan) {
    scope.setTag('organization.plan', requestContext.organizationPlan);
  }

  if (request.user) {
    scope.setUser({
      id: request.user.id,
      role: request.user.role,
    });
  } else if (request.clientAuth) {
    scope.setUser({
      id: request.clientAuth.id,
      phone: request.clientAuth.phone,
    });
  }

  scope.setContext('request', {
    headers: {
      origin: request.get('origin'),
      referer: request.get('referer'),
      userAgent: request.get('user-agent'),
    },
    ip: request.ip,
    method: request.method,
    path: request.path,
  });
};

export const initializeSentry = (serviceName: string) => {
  if (initialized) {
    return;
  }

  initialized = true;

  if (!env.SENTRY_DSN) {
    logger.info('Sentry disabled because SENTRY_DSN is not configured', { serviceName });
    return;
  }

  Sentry.init({
    dsn: env.SENTRY_DSN,
    enabled: true,
    environment: env.SENTRY_ENVIRONMENT,
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    initialScope: {
      tags: {
        service: serviceName,
      },
    },
  });

  logger.info('Sentry initialized', {
    serviceName,
    environment: env.SENTRY_ENVIRONMENT,
  });
};

export const captureException = (error: unknown, context?: CaptureContext) => {
  if (!env.SENTRY_DSN) {
    return;
  }

  const normalizedError = error instanceof Error ? error : new Error(String(error));

  Sentry.withScope((scope) => {
    if (context?.request) {
      applyRequestScope(scope, context.request);
    }

    if (context?.extra) {
      for (const [key, value] of Object.entries(context.extra)) {
        scope.setExtra(key, value);
      }
    }

    Sentry.captureException(normalizedError);
  });
};

export const flushSentry = async (timeoutMs = 2_000) => {
  if (!env.SENTRY_DSN) {
    return true;
  }

  return Sentry.flush(timeoutMs);
};

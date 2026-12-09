import type { NextFunction, Request, Response } from 'express';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { prisma } from '@/config/database';
import { env } from '@/config/env';
import { createQueue } from '@/jobs/queue';
import { logger } from '@/utils/logger';

const metricsRegistry = new Registry();

collectDefaultMetrics({
  register: metricsRegistry,
  prefix: 'taxi_nodejs_',
});

const httpRequestsTotal = new Counter({
  name: 'taxi_http_requests_total',
  help: 'Total HTTP requests handled by the backend API.',
  labelNames: ['method', 'route', 'status_code'],
  registers: [metricsRegistry],
});

const httpRequestDurationSeconds = new Histogram({
  name: 'taxi_http_request_duration_seconds',
  help: 'Duration of HTTP requests handled by the backend API.',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [metricsRegistry],
});

const bullQueueDepth = new Gauge({
  name: 'taxi_bull_queue_depth',
  help: 'Pending Bull jobs grouped by queue.',
  labelNames: ['queue'],
  registers: [metricsRegistry],
});

const websocketConnections = new Gauge({
  name: 'taxi_websocket_connections',
  help: 'Active WebSocket connections grouped by namespace.',
  labelNames: ['namespace'],
  registers: [metricsRegistry],
});

const outboxPendingEvents = new Gauge({
  name: 'taxi_outbox_pending_events',
  help: 'Outbox events waiting to be published.',
  registers: [metricsRegistry],
});

const metricsCollectionFailures = new Counter({
  name: 'taxi_metrics_collection_failures_total',
  help: 'Failures while collecting operational metrics.',
  labelNames: ['source'],
  registers: [metricsRegistry],
});

const MONITORED_QUEUE_NAMES = ['notifications:email', 'notifications:sms', 'reports', 'ride-offers'] as const;

const buildRouteLabel = (request: Request) => {
  const routePath = request.route?.path;

  if (typeof routePath === 'string') {
    const combinedRoute = `${request.baseUrl}${routePath === '/' ? '' : routePath}` || '/';
    return combinedRoute || '/';
  }

  if (request.baseUrl) {
    return `${request.baseUrl}/*`;
  }

  if (request.path === '/metrics') {
    return '/metrics';
  }

  if (request.path.startsWith('/health')) {
    return '/health/*';
  }

  return 'unmatched';
};

const normalizeDuration = (startTime: bigint) => Number(process.hrtime.bigint() - startTime) / 1_000_000_000;

const refreshBullQueueMetrics = async () => {
  await Promise.all(
    MONITORED_QUEUE_NAMES.map(async (queueName) => {
      try {
        const queue = createQueue(queueName);
        const counts = await queue.getJobCounts();
        const depth = (counts.waiting ?? 0) + (counts.active ?? 0) + (counts.delayed ?? 0);

        bullQueueDepth.set({ queue: queueName }, depth);
      } catch (error) {
        metricsCollectionFailures.inc({ source: `bull:${queueName}` });
        logger.warn('Failed to collect Bull queue depth metric', {
          queueName,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })
  );
};

const refreshOutboxMetrics = async () => {
  try {
    const pendingCount = await prisma.outboxEvent.count({
      where: {
        publishedAt: null,
      },
    });

    outboxPendingEvents.set(pendingCount);
  } catch (error) {
    metricsCollectionFailures.inc({ source: 'outbox' });
    logger.warn('Failed to collect outbox backlog metric', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

const collectOperationalMetrics = async () => {
  await Promise.all([refreshBullQueueMetrics(), refreshOutboxMetrics()]);
};

const extractMetricsToken = (request: Request) => {
  const bearerToken = request.headers.authorization?.startsWith('Bearer ')
    ? request.headers.authorization.slice('Bearer '.length).trim()
    : '';
  const headerToken = typeof request.headers['x-metrics-token'] === 'string'
    ? request.headers['x-metrics-token'].trim()
    : '';

  return bearerToken || headerToken;
};

export const metricsMiddleware = (request: Request, response: Response, next: NextFunction) => {
  const startTime = process.hrtime.bigint();

  response.on('finish', () => {
    const route = buildRouteLabel(request);
    const statusCode = String(response.statusCode);
    const labels = {
      method: request.method,
      route,
      status_code: statusCode,
    };

    httpRequestsTotal.inc(labels);
    httpRequestDurationSeconds.observe(labels, normalizeDuration(startTime));
  });

  next();
};

export const metricsHandler = async (_request: Request, response: Response, next: NextFunction) => {
  try {
    await collectOperationalMetrics();
    response.setHeader('Content-Type', metricsRegistry.contentType);
    response.send(await metricsRegistry.metrics());
  } catch (error) {
    next(error);
  }
};

export const guardMetricsEndpoint = (request: Request, response: Response, next: NextFunction) => {
  if (!env.METRICS_ENABLED) {
    response.status(404).send('Not Found');
    return;
  }

  if (!env.METRICS_TOKEN?.trim()) {
    if (env.NODE_ENV === 'production') {
      response.status(404).send('Not Found');
      return;
    }

    next();
    return;
  }

  if (extractMetricsToken(request) !== env.METRICS_TOKEN.trim()) {
    response.status(401).send('Unauthorized');
    return;
  }

  next();
};

export const incrementWebsocketConnections = (namespace: string) => {
  websocketConnections.inc({ namespace });
};

export const decrementWebsocketConnections = (namespace: string) => {
  websocketConnections.dec({ namespace });
};

export const getMetricsRegistry = () => metricsRegistry;


import { runInTransaction, type DatabaseClient } from '@/config/database';
import { prismaBaseClient } from '@/prisma/client';
import { env } from '@/config/env';
import { runWithTenantContext } from '@/middleware/tenant.middleware';
import {
  handleNotificationEmailRequestedOutboxEvent,
  handleNotificationSmsRequestedOutboxEvent,
} from '@/modules/notifications/infrastructure/events/notification-outbox.handlers';
import {
  handleReportExportRequestedOutboxEvent,
  handleReportExportCompletedOutboxEvent,
  handleReportExportFailedOutboxEvent,
} from '@/modules/reports/infrastructure/events/report-export-outbox.handlers';
import {
  handleRideAssignedOutboxEvent,
  handleRideCancelledOutboxEvent,
  handleRideCompletedOutboxEvent,
  handleRideEnRouteOutboxEvent,
  handleRideReassignedOutboxEvent,
  handleRideStartedOutboxEvent,
} from '@/modules/rides/infrastructure/events/ride-outbox.handlers';
import { outboxRepository } from '@/repositories/outbox.repository';
import type { DomainEvent } from '@/shared/outbox/domain-events';
import { calculateOutboxNextAttemptAt } from '@/shared/outbox/outbox.retry';
import { logger } from '@/utils/logger';

type AfterCommitAction = () => Promise<void> | void;
type DomainEventHandlerResult = void | AfterCommitAction | AfterCommitAction[];
type DomainEventHandler = (event: DomainEvent, db: DatabaseClient) => Promise<DomainEventHandlerResult> | DomainEventHandlerResult;

const toAfterCommitActions = (result: DomainEventHandlerResult): AfterCommitAction[] => {
  if (!result) {
    return [];
  }

  return Array.isArray(result) ? result : [result];
};

const logPublishedEvent: DomainEventHandler = async (event) => {
  logger.info('Domain event published', event);
};

const handlers: Record<DomainEvent['type'], DomainEventHandler> = {
  'vehicle.created': logPublishedEvent,
  'vehicle.updated': logPublishedEvent,
  'vehicle.retired': logPublishedEvent,
  'driver.updated': logPublishedEvent,
  'driver.availability-changed': logPublishedEvent,
  'driver.vehicle-changed': logPublishedEvent,
  'ride.assignment-requested': logPublishedEvent,
  'ride.assigned': handleRideAssignedOutboxEvent as DomainEventHandler,
  'ride.reassigned': handleRideReassignedOutboxEvent as DomainEventHandler,
  'ride.en_route': handleRideEnRouteOutboxEvent as DomainEventHandler,
  'ride.started': handleRideStartedOutboxEvent as DomainEventHandler,
  'ride.completed': handleRideCompletedOutboxEvent as DomainEventHandler,
  'ride.cancelled': handleRideCancelledOutboxEvent as DomainEventHandler,
  'notification.email-requested': handleNotificationEmailRequestedOutboxEvent as DomainEventHandler,
  'notification.sms-requested': handleNotificationSmsRequestedOutboxEvent as DomainEventHandler,
  'report-export.requested': handleReportExportRequestedOutboxEvent as DomainEventHandler,
  'report-export.processing': logPublishedEvent,
  'report-export.completed': handleReportExportCompletedOutboxEvent as DomainEventHandler,
  'report-export.failed': handleReportExportFailedOutboxEvent as DomainEventHandler,
};

let activeFlush: Promise<number> | null = null;

const flushPendingEvents = async (limit: number) => {
  const events = await outboxRepository.claimPending(limit, env.OUTBOX_CLAIM_TTL_MS);

  for (const event of events) {
    try {
      if (!event.organizationId) {
        throw new Error('Outbox event is missing its organization.');
      }

      const organization = await prismaBaseClient.organization.findUnique({
        where: { id: event.organizationId, isActive: true },
        select: { id: true, plan: true, slug: true },
      });
      if (!organization) {
        throw new Error('Outbox event organization is unavailable.');
      }

      await runWithTenantContext(
        { organizationId: organization.id, plan: organization.plan, slug: organization.slug },
        async () => {
        const afterCommitActions: AfterCommitAction[] = [];

        await runInTransaction(async (tx) => {
          const handler = handlers[event.payload.type];

          afterCommitActions.push(...toAfterCommitActions(await handler(event.payload, tx)));
          await outboxRepository.markPublished(event.id, tx);
        });

        for (const action of afterCommitActions) {
          try {
            await action();
          } catch (error) {
            logger.warn('Failed to execute outbox post-commit action', {
              eventId: event.id,
              eventType: event.eventType,
              error,
            });
          }
        }
        }
      );
    } catch (error) {
      const nextAttemptAt = calculateOutboxNextAttemptAt(event.attempts, new Date(), {
        baseDelayMs: env.OUTBOX_RETRY_BASE_DELAY_MS,
        maxDelayMs: env.OUTBOX_RETRY_MAX_DELAY_MS,
      });

      await outboxRepository.markFailed(
        event.id,
        error instanceof Error ? error.message : 'Unknown relay error',
        nextAttemptAt
      );
      logger.error('Failed to relay outbox event', {
        eventId: event.id,
        eventType: event.eventType,
        attempts: event.attempts,
        nextAttemptAt: nextAttemptAt.toISOString(),
        error,
      });
    }
  }

  return events.length;
};

export const outboxRelay = {
  async flushPending(limit = env.OUTBOX_BATCH_SIZE) {
    if (activeFlush) {
      return activeFlush;
    }

    activeFlush = flushPendingEvents(limit);

    try {
      return await activeFlush;
    } finally {
      activeFlush = null;
    }
  },
};

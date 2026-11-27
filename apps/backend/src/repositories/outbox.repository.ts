import type { DispatchRideAssignmentRationale } from '@taxi/shared';
import type { Prisma } from '@prisma/client';
import { prisma, type DatabaseClient } from '@/config/database';
import type { DomainEvent, StoredOutboxEvent } from '@/shared/outbox/domain-events';

const toStoredOutboxEvent = (
  event: Prisma.OutboxEventGetPayload<Record<string, never>>
): StoredOutboxEvent => ({
  id: event.id,
  organizationId: event.organizationId,
  aggregateType: event.aggregateType,
  aggregateId: event.aggregateId,
  eventType: event.eventType,
  payload: event.payload as DomainEvent,
  attempts: event.attempts,
  errorMessage: event.errorMessage ?? undefined,
  createdAt: event.createdAt.toISOString(),
  nextAttemptAt: event.nextAttemptAt.toISOString(),
  publishedAt: event.publishedAt?.toISOString(),
  failedAt: event.failedAt?.toISOString(),
});

export const outboxRepository = {
  async enqueue(event: DomainEvent, db: DatabaseClient = prisma) {
    const createdEvent = await db.outboxEvent.create({
      data: {
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        eventType: event.type,
        payload: event as Prisma.InputJsonValue,
      },
    });

    return toStoredOutboxEvent(createdEvent);
  },

  async claimPending(limit = 50, claimTtlMs = 30000, db: DatabaseClient = prisma) {
    const now = new Date();
    const claimUntil = new Date(now.getTime() + claimTtlMs);
    const events = await db.outboxEvent.findMany({
      where: {
        publishedAt: null,
        nextAttemptAt: {
          lte: now,
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
      take: limit,
    });

    const claimedEvents: StoredOutboxEvent[] = [];

    for (const event of events) {
      const { count } = await db.outboxEvent.updateMany({
        where: {
          id: event.id,
          publishedAt: null,
          nextAttemptAt: {
            lte: now,
          },
        },
        data: {
          attempts: {
            increment: 1,
          },
          nextAttemptAt: claimUntil,
        },
      });

      if (count === 1) {
        claimedEvents.push(
          toStoredOutboxEvent({
            ...event,
            attempts: event.attempts + 1,
            nextAttemptAt: claimUntil,
          })
        );
      }
    }

    return claimedEvents;
  },

  async findLatestRideAssignmentRationaleByRideIds(
    rideIds: string[],
    db: DatabaseClient = prisma
  ): Promise<Record<string, DispatchRideAssignmentRationale>> {
    if (!rideIds.length) {
      return {};
    }

    const events = await db.outboxEvent.findMany({
      where: {
        aggregateType: 'ride',
        aggregateId: {
          in: rideIds,
        },
        eventType: {
          in: ['ride.assignment-requested', 'ride.reassigned'],
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const rationaleByRideId: Record<string, DispatchRideAssignmentRationale> = {};

    for (const event of events) {
      const payload = event.payload as DomainEvent;
      const rideId = event.aggregateId;
      const rationale = rationaleByRideId[rideId] ?? {};

      if (payload.type === 'ride.assignment-requested' && !rationale.latestAssignmentRequested) {
        rationale.latestAssignmentRequested = payload.payload;
      }

      if (payload.type === 'ride.reassigned' && !rationale.latestReassignment) {
        rationale.latestReassignment = payload.payload;
      }

      if (rationale.latestAssignmentRequested || rationale.latestReassignment) {
        rationaleByRideId[rideId] = rationale;
      }
    }

    return rationaleByRideId;
  },

  async markPublished(id: string, db: DatabaseClient = prisma) {
    const publishedAt = new Date();
    const event = await db.outboxEvent.update({
      where: { id },
      data: {
        publishedAt,
        nextAttemptAt: publishedAt,
        failedAt: null,
        errorMessage: null,
      },
    });

    return toStoredOutboxEvent(event);
  },

  async markFailed(id: string, errorMessage: string, nextAttemptAt: Date, db: DatabaseClient = prisma) {
    const event = await db.outboxEvent.update({
      where: { id },
      data: {
        failedAt: new Date(),
        errorMessage,
        nextAttemptAt,
      },
    });

    return toStoredOutboxEvent(event);
  },
};

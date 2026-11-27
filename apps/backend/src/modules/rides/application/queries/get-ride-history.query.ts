import { RIDE_CANCEL_REASON_LABELS, type RideHistoryEntry } from '@taxi/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { rideIncludeRelations } from '@/repositories/mappers';
import { NotFoundError } from '@/shared/domain/domain.error';

type AuditLogEntry = Awaited<ReturnType<typeof loadRideAuditEntries>>[number];

const toTimestamp = (value?: Date | null) => value?.toISOString();

const isJsonRecord = (value: Prisma.JsonValue | null | undefined): value is Prisma.JsonObject =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const getJsonString = (value: Prisma.JsonValue | null | undefined, key: string) => {
  if (!isJsonRecord(value)) {
    return undefined;
  }

  const entry = value[key];
  return typeof entry === 'string' && entry.length > 0 ? entry : undefined;
};

const toMetadataRecord = (value: Prisma.JsonValue | null | undefined): RideHistoryEntry['metadata'] => {
  if (!isJsonRecord(value)) {
    return undefined;
  }

  const metadataEntries = Object.entries(value).flatMap(([key, entry]) => {
    if (typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean' || entry === null) {
      return [[key, entry] as const];
    }

    return [];
  });

  return metadataEntries.length ? Object.fromEntries(metadataEntries) : undefined;
};

const buildHistoryEntryId = (rideId: string, type: RideHistoryEntry['type'], createdAt: string, suffix: string) =>
  `${rideId}:${type}:${createdAt}:${suffix}`;

const loadRideAuditEntries = (rideId: string) =>
  prisma.auditLog.findMany({
    where: {
      entityType: 'Ride',
      entityId: rideId,
      action: {
        in: ['RIDE_REASSIGNED', 'RIDE_CANCELLED'],
      },
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

export const createGetRideHistoryQuery = () => ({
  async execute(rideId: string): Promise<RideHistoryEntry[]> {
    const [ride, auditEntries] = await Promise.all([
      prisma.ride.findUnique({
        where: { id: rideId },
        include: rideIncludeRelations,
      }),
      loadRideAuditEntries(rideId),
    ]);

    if (!ride) {
      throw new NotFoundError(`Ride ${rideId} was not found`, 'RIDE_NOT_FOUND');
    }

    const driverIds = Array.from(
      new Set(
        auditEntries.flatMap((entry) => {
          if (entry.action !== 'RIDE_REASSIGNED') {
            return [];
          }

          return [
            getJsonString(entry.newData, 'previousDriverId'),
            getJsonString(entry.newData, 'newDriverId'),
          ].filter((value): value is string => Boolean(value));
        })
      )
    );

    const drivers = driverIds.length
      ? await prisma.driver.findMany({
          where: {
            id: {
              in: driverIds,
            },
          },
          select: {
            id: true,
            fullName: true,
          },
        })
      : [];
    const driversById = new Map(drivers.map((driver) => [driver.id, driver.fullName]));

    const entries: RideHistoryEntry[] = [
      {
        id: buildHistoryEntryId(ride.id, 'CREATED', toTimestamp(ride.createdAt) ?? new Date().toISOString(), 'created'),
        rideId: ride.id,
        type: 'CREATED',
        title: 'Cursă creată',
        description: `${ride.pickupAddress} → ${ride.dropoffAddress}`,
        status: ride.assignedAt ? 'ASSIGNED' : 'PENDING',
        createdAt: toTimestamp(ride.createdAt) ?? new Date().toISOString(),
      },
    ];

    if (ride.assignedAt) {
      const assignmentDescription = [ride.driver?.fullName, ride.vehicle?.plateNumber].filter(Boolean).join(' • ');

      entries.push({
        id: buildHistoryEntryId(ride.id, 'ASSIGNED', toTimestamp(ride.assignedAt) ?? new Date().toISOString(), 'assigned'),
        rideId: ride.id,
        type: 'ASSIGNED',
        title: 'Cursă asignată',
        description: assignmentDescription || 'Un șofer a fost asignat pe cursă.',
        status: 'ASSIGNED',
        createdAt: toTimestamp(ride.assignedAt) ?? new Date().toISOString(),
      });
    }

    for (const entry of auditEntries) {
      if (entry.action !== 'RIDE_REASSIGNED') {
        continue;
      }

      const previousDriverId = getJsonString(entry.newData, 'previousDriverId');
      const newDriverId = getJsonString(entry.newData, 'newDriverId');
      const reason = getJsonString(entry.newData, 'reason');
      const previousDriverName = previousDriverId ? driversById.get(previousDriverId) : undefined;
      const newDriverName = newDriverId ? driversById.get(newDriverId) : undefined;

      entries.push({
        id: buildHistoryEntryId(ride.id, 'REASSIGNED', entry.createdAt.toISOString(), entry.id),
        rideId: ride.id,
        type: 'REASSIGNED',
        title: 'Cursă reasignată',
        description: [previousDriverName ? `de la ${previousDriverName}` : undefined, newDriverName ? `către ${newDriverName}` : undefined]
          .filter(Boolean)
          .join(' ')
          .trim() || 'Cursa a fost mutată către alt șofer.',
        status: 'ASSIGNED',
        createdAt: entry.createdAt.toISOString(),
        actorId: entry.user?.id ?? undefined,
        actorEmail: entry.user?.email ?? undefined,
        metadata: {
          ...(toMetadataRecord(entry.newData) ?? {}),
          reason: reason ?? null,
        },
      });
    }

    if (ride.startedAt) {
      entries.push({
        id: buildHistoryEntryId(ride.id, 'STARTED', toTimestamp(ride.startedAt) ?? new Date().toISOString(), 'started'),
        rideId: ride.id,
        type: 'STARTED',
        title: 'Cursa a început',
        description: ride.driver?.fullName ? `Șoferul ${ride.driver.fullName} a pornit cursa.` : 'Șoferul a pornit cursa.',
        status: 'IN_PROGRESS',
        createdAt: toTimestamp(ride.startedAt) ?? new Date().toISOString(),
      });
    }

    if (ride.completedAt) {
      entries.push({
        id: buildHistoryEntryId(ride.id, 'COMPLETED', toTimestamp(ride.completedAt) ?? new Date().toISOString(), 'completed'),
        rideId: ride.id,
        type: 'COMPLETED',
        title: 'Cursă finalizată',
        description: ride.price ? `Tarif final ${Number(ride.price).toFixed(2)} RON.` : 'Cursa a fost finalizată.',
        status: 'COMPLETED',
        createdAt: toTimestamp(ride.completedAt) ?? new Date().toISOString(),
      });
    }

    if (ride.cancelledAt) {
      const cancelAuditEntry = auditEntries.find((entry) => entry.action === 'RIDE_CANCELLED');
      const cancellationDescription = ride.cancelReason ? RIDE_CANCEL_REASON_LABELS[ride.cancelReason] : 'Cursa a fost anulată.';
      const cancelNotes = getJsonString(cancelAuditEntry?.newData, 'notes');

      entries.push({
        id: buildHistoryEntryId(ride.id, 'CANCELLED', toTimestamp(ride.cancelledAt) ?? new Date().toISOString(), 'cancelled'),
        rideId: ride.id,
        type: 'CANCELLED',
        title: 'Cursă anulată',
        description: cancelNotes ? `${cancellationDescription} • ${cancelNotes}` : cancellationDescription,
        status: 'CANCELLED',
        reason: ride.cancelReason ?? undefined,
        createdAt: toTimestamp(ride.cancelledAt) ?? new Date().toISOString(),
        actorId: cancelAuditEntry?.user?.id ?? ride.cancelledBy ?? undefined,
        actorEmail: cancelAuditEntry?.user?.email ?? undefined,
        metadata: toMetadataRecord(cancelAuditEntry?.newData),
      });
    }

    return entries.sort((leftEntry, rightEntry) => new Date(rightEntry.createdAt).getTime() - new Date(leftEntry.createdAt).getTime());
  },
});

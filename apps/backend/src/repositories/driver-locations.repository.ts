import type { DriverLocationSource, Prisma } from '@prisma/client';
import { prisma, type DatabaseClient, runInTransaction } from '@/config/database';
import { mapDriverLocationRecord } from '@/repositories/mappers';

type DriverLocationWriteInput = {
  driverId: string;
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  accuracyM?: number;
  recordedAt?: Date;
  source?: DriverLocationSource;
  syncedAt?: Date;
};

type DriverLocationBatchWriteInput = Omit<DriverLocationWriteInput, 'driverId'> & {
  recordedAt: Date;
};

const buildDriverUpdateFromLocation = (payload: DriverLocationWriteInput) => ({
  lastLat: payload.lat,
  lastLng: payload.lng,
  lastSeenAt:
    payload.source === 'OFFLINE_BUFFER'
      ? payload.recordedAt ?? payload.syncedAt ?? new Date()
      : payload.syncedAt ?? new Date(),
});

const toCreateManyInput = (driverId: string, payload: DriverLocationBatchWriteInput[], syncedAt: Date) =>
  payload.map((entry) => ({
    driverId,
    lat: entry.lat,
    lng: entry.lng,
    heading: entry.heading === undefined ? 0 : Math.round(entry.heading),
    speedKmh: entry.speedKmh === undefined ? 0 : Math.round(entry.speedKmh),
    accuracyM: entry.accuracyM === undefined ? 0 : Math.round(entry.accuracyM),
    recordedAt: entry.recordedAt,
    source: entry.source ?? 'OFFLINE_BUFFER',
    syncedAt: entry.syncedAt ?? syncedAt,
  })) satisfies Prisma.DriverLocationCreateManyInput[];

export const driverLocationsRepository = {
  async create(payload: DriverLocationWriteInput, db: DatabaseClient = prisma) {
    const syncedAt = payload.syncedAt ?? new Date();
    const recordedAt = payload.recordedAt ?? syncedAt;

    const persist = async (client: DatabaseClient) => {
      const location = await client.driverLocation.create({
        data: {
          driverId: payload.driverId,
          lat: payload.lat,
          lng: payload.lng,
          heading: payload.heading === undefined ? 0 : Math.round(payload.heading),
          speedKmh: payload.speedKmh === undefined ? 0 : Math.round(payload.speedKmh),
          accuracyM: payload.accuracyM === undefined ? 0 : Math.round(payload.accuracyM),
          source: payload.source ?? 'LIVE',
          syncedAt,
          recordedAt,
        },
      });
      await client.driver.update({
        where: {
          id: payload.driverId,
        },
        data: buildDriverUpdateFromLocation({
          ...payload,
          syncedAt,
        }),
      });
      return location;
    };

    const location = db === prisma ? await runInTransaction(persist) : await persist(db);

    return mapDriverLocationRecord(location);
  },

  async createBatch(driverId: string, payload: DriverLocationBatchWriteInput[]) {
    const sortedPayload = [...payload].sort((left, right) => left.recordedAt.getTime() - right.recordedAt.getTime());
    const lastLocation = sortedPayload.at(-1);

    if (!lastLocation) {
      return {
        processedCount: 0,
        lastLocation: undefined,
      };
    }

    const syncedAt = new Date();

    return runInTransaction(async (tx) => {
      const result = await tx.driverLocation.createMany({
        data: toCreateManyInput(driverId, sortedPayload, syncedAt),
      });

      await tx.driver.update({
        where: {
          id: driverId,
        },
        data: buildDriverUpdateFromLocation({
          driverId,
          lat: lastLocation.lat,
          lng: lastLocation.lng,
          heading: lastLocation.heading === undefined ? 0 : Math.round(lastLocation.heading),
          speedKmh: lastLocation.speedKmh === undefined ? 0 : Math.round(lastLocation.speedKmh),
          accuracyM: lastLocation.accuracyM === undefined ? 0 : Math.round(lastLocation.accuracyM),
          source: lastLocation.source ?? 'OFFLINE_BUFFER',
          recordedAt: lastLocation.recordedAt,
          syncedAt,
        }),
      });

      return {
        processedCount: result.count,
        lastLocation: {
          lat: lastLocation.lat,
          lng: lastLocation.lng,
          heading: lastLocation.heading === undefined ? 0 : Math.round(lastLocation.heading),
        },
      };
    });
  },
};

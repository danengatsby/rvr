import { runInTransaction } from '@/config/database';
import type {
  RideCreatePersistencePayload,
  RideUpdatePersistencePayload,
  RideWriteTransactionPort,
} from '@/modules/rides/domain/ports';
import type { RideDomainEvent } from '@/modules/rides/domain/events/ride.domain-event';
import { ridesRepository } from '@/repositories/rides.repository';
import { outboxRepository } from '@/repositories/outbox.repository';

const enqueueRideEvents = async (events: RideDomainEvent[], db: Parameters<typeof outboxRepository.enqueue>[1]) => {
  for (const event of events) {
    await outboxRepository.enqueue(event, db);
  }
};

export const rideWriteTransactionAdapter: RideWriteTransactionPort = {
  async createRide(payload: RideCreatePersistencePayload, events: RideDomainEvent[] = []) {
    return runInTransaction(async (tx) => {
      const ride = await ridesRepository.create(payload, tx);
      await enqueueRideEvents(events, tx);
      return ride;
    });
  },

  async updateRide(id: string, payload: RideUpdatePersistencePayload, events: RideDomainEvent[] = []) {
    return runInTransaction(async (tx) => {
      const ride = await ridesRepository.update(id, payload, tx);
      await enqueueRideEvents(events, tx);
      return ride;
    });
  },
};

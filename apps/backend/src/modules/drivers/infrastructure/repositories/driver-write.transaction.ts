import type { DriverCreateInput, DriverStatus } from '@taxi/shared';
import { runInTransaction } from '@/config/database';
import type { DriverStoredAvatarInput, DriverStoredDocumentInput, DriverWriteTransactionPort } from '@/modules/drivers/domain/ports';
import { driversRepository } from '@/repositories/drivers.repository';
import { outboxRepository } from '@/repositories/outbox.repository';

export const driverWriteTransactionAdapter: DriverWriteTransactionPort = {
  async updateDriver(id: string, payload: Partial<DriverCreateInput>) {
    const driver = await runInTransaction(async (tx) => {
      const updatedDriver = await driversRepository.update(id, payload, tx);

      await outboxRepository.enqueue(
        {
          type: 'driver.updated',
          aggregateType: 'driver',
          aggregateId: updatedDriver.id,
          occurredAt: new Date().toISOString(),
          payload: {
            driverId: updatedDriver.id,
            status: updatedDriver.status,
            currentVehicleId: updatedDriver.currentVehicleId,
          },
        },
        tx
      );

      return updatedDriver;
    });

    return driver;
  },

  async setVehicle(id: string, vehicleId?: string) {
    const driver = await runInTransaction(async (tx) => {
      const previousDriver = await driversRepository.findById(id, tx);
      const updatedDriver = await driversRepository.setVehicle(id, vehicleId, tx);

      await outboxRepository.enqueue(
        {
          type: 'driver.vehicle-changed',
          aggregateType: 'driver',
          aggregateId: updatedDriver.id,
          occurredAt: new Date().toISOString(),
          payload: {
            driverId: updatedDriver.id,
            previousVehicleId: previousDriver?.currentVehicleId,
            nextVehicleId: updatedDriver.currentVehicleId,
          },
        },
        tx
      );

      return updatedDriver;
    });

    return driver;
  },

  async setAvailability(id: string, status: DriverStatus) {
    const driver = await runInTransaction(async (tx) => {
      const previousDriver = await driversRepository.findById(id, tx);
      const updatedDriver = await driversRepository.setAvailability(id, status, tx);

      await outboxRepository.enqueue(
        {
          type: 'driver.availability-changed',
          aggregateType: 'driver',
          aggregateId: updatedDriver.id,
          occurredAt: new Date().toISOString(),
          payload: {
            driverId: updatedDriver.id,
            previousStatus: previousDriver?.status ?? updatedDriver.status,
            nextStatus: updatedDriver.status,
          },
        },
        tx
      );

      return updatedDriver;
    });

    return driver;
  },

  async setAvatar(id: string, payload: DriverStoredAvatarInput) {
    const driver = await runInTransaction(async (tx) => {
      const updatedDriver = await driversRepository.setAvatar(id, payload, tx);

      await outboxRepository.enqueue(
        {
          type: 'driver.updated',
          aggregateType: 'driver',
          aggregateId: updatedDriver.id,
          occurredAt: new Date().toISOString(),
          payload: {
            driverId: updatedDriver.id,
            status: updatedDriver.status,
            currentVehicleId: updatedDriver.currentVehicleId,
          },
        },
        tx
      );

      return updatedDriver;
    });

    return driver;
  },

  async addDocument(id: string, payload: DriverStoredDocumentInput) {
    const driver = await runInTransaction(async (tx) => {
      const updatedDriver = await driversRepository.addDocument(id, payload, tx);

      await outboxRepository.enqueue(
        {
          type: 'driver.updated',
          aggregateType: 'driver',
          aggregateId: updatedDriver.id,
          occurredAt: new Date().toISOString(),
          payload: {
            driverId: updatedDriver.id,
            status: updatedDriver.status,
            currentVehicleId: updatedDriver.currentVehicleId,
          },
        },
        tx
      );

      return updatedDriver;
    });

    return driver;
  },
};

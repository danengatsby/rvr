import type { VehicleCreateInput } from '@taxi/shared';
import { runInTransaction } from '@/config/database';
import type { FleetWriteTransactionPort, VehicleStoredDocumentInput } from '@/modules/fleet/domain/ports';
import { outboxRepository } from '@/repositories/outbox.repository';
import { vehiclesRepository } from '@/repositories/vehicles.repository';

export const fleetWriteTransactionAdapter: FleetWriteTransactionPort = {
  async createVehicle(payload: VehicleCreateInput) {
    const vehicle = await runInTransaction(async (tx) => {
      const createdVehicle = await vehiclesRepository.create(payload, tx);

      await outboxRepository.enqueue(
        {
          type: 'vehicle.created',
          aggregateType: 'vehicle',
          aggregateId: createdVehicle.id,
          occurredAt: new Date().toISOString(),
          payload: {
            vehicleId: createdVehicle.id,
            plateNumber: createdVehicle.plateNumber,
            status: createdVehicle.status,
          },
        },
        tx
      );

      return createdVehicle;
    });

    return vehicle;
  },

  async updateVehicle(id: string, payload: Partial<VehicleCreateInput>) {
    const vehicle = await runInTransaction(async (tx) => {
      const updatedVehicle = await vehiclesRepository.update(id, payload, tx);

      await outboxRepository.enqueue(
        {
          type: 'vehicle.updated',
          aggregateType: 'vehicle',
          aggregateId: updatedVehicle.id,
          occurredAt: new Date().toISOString(),
          payload: {
            vehicleId: updatedVehicle.id,
            plateNumber: updatedVehicle.plateNumber,
            status: updatedVehicle.status,
          },
        },
        tx
      );

      return updatedVehicle;
    });

    return vehicle;
  },

  async addVehicleDocument(id: string, payload: VehicleStoredDocumentInput) {
    const vehicle = await runInTransaction(async (tx) => {
      const updatedVehicle = await vehiclesRepository.addDocument(id, payload, tx);

      await outboxRepository.enqueue(
        {
          type: 'vehicle.updated',
          aggregateType: 'vehicle',
          aggregateId: updatedVehicle.id,
          occurredAt: new Date().toISOString(),
          payload: {
            vehicleId: updatedVehicle.id,
            plateNumber: updatedVehicle.plateNumber,
            status: updatedVehicle.status,
          },
        },
        tx
      );

      return updatedVehicle;
    });

    return vehicle;
  },

  async retireVehicle(id: string) {
    const vehicle = await runInTransaction(async (tx) => {
      const retiredVehicle = await vehiclesRepository.softDelete(id, tx);

      await outboxRepository.enqueue(
        {
          type: 'vehicle.retired',
          aggregateType: 'vehicle',
          aggregateId: retiredVehicle.id,
          occurredAt: new Date().toISOString(),
          payload: {
            vehicleId: retiredVehicle.id,
            plateNumber: retiredVehicle.plateNumber,
            status: retiredVehicle.status,
          },
        },
        tx
      );

      return retiredVehicle;
    });

    return vehicle;
  },
};

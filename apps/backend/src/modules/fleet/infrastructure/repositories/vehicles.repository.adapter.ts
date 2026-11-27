import type { FleetRepositoryPort } from '@/modules/fleet/domain/ports';
import { vehiclesRepository } from '@/repositories/vehicles.repository';

export const fleetRepositoryAdapter: FleetRepositoryPort = {
  findAll: () => vehiclesRepository.findAll(),
  findMany: (page, pageSize) => vehiclesRepository.findMany(page, pageSize),
  findById: (id) => vehiclesRepository.findById(id),
  create: (payload) => vehiclesRepository.create(payload),
  update: (id, payload) => vehiclesRepository.update(id, payload),
  softDelete: (id) => vehiclesRepository.softDelete(id),
  findExpiring: (withinDays) => vehiclesRepository.findExpiring(withinDays),
  getStats: () => vehiclesRepository.getStats(),
};

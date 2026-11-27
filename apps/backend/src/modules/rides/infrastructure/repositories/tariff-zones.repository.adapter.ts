import type { TariffZoneRepositoryPort } from '@/modules/rides/domain/ports';
import { tariffZonesRepository } from '@/repositories/tariff-zones.repository';

export const tariffZoneRepositoryAdapter: TariffZoneRepositoryPort = {
  findById: (id) => tariffZonesRepository.findById(id),
  findByName: (name) => tariffZonesRepository.findByName(name),
  findDefault: () => tariffZonesRepository.findDefault(),
  findContainingCoordinates: (coordinates) => tariffZonesRepository.findContainingCoordinates(coordinates),
};

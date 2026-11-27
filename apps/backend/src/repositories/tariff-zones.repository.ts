import type { LatLng } from '@/modules/rides/domain/ports';
import { isPointInsidePolygon } from '@/modules/rides/domain/services/tariff-zone-polygon.domain-service';
import { prisma } from '@/config/database';
import { mapTariffZoneRecord, tariffZoneSelectFields } from '@/repositories/mappers';

export const tariffZonesRepository = {
  async findById(id?: string) {
    if (!id) {
      return null;
    }

    const zone = await prisma.tariffZone.findUnique({
      where: { id },
      select: tariffZoneSelectFields,
    });

    return zone ? mapTariffZoneRecord(zone) : null;
  },

  async findByName(name: string) {
    const zone = await prisma.tariffZone.findFirst({
      where: { name },
      select: tariffZoneSelectFields,
    });

    return zone ? mapTariffZoneRecord(zone) : null;
  },

  async findDefault() {
    const zone = await prisma.tariffZone.findFirst({
      where: { isActive: true },
      orderBy: [{ isDefault: 'desc' }, { priority: 'desc' }, { createdAt: 'asc' }],
      select: tariffZoneSelectFields,
    });

    return zone ? mapTariffZoneRecord(zone) : null;
  },

  async findContainingCoordinates(coordinates: LatLng) {
    const zones = await prisma.tariffZone.findMany({
      where: { isActive: true },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      select: tariffZoneSelectFields,
    });

    const zone = zones.find((entry) =>
      isPointInsidePolygon(coordinates, Array.isArray(entry.polygon) ? (entry.polygon as Array<LatLng>) : [])
    );

    return zone ? mapTariffZoneRecord(zone) : null;
  },
};

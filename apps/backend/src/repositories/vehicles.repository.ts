import type { Prisma } from '@prisma/client';
import type { VehicleRecord } from '@taxi/shared';
import { prisma, type DatabaseClient } from '@/config/database';
import type { VehicleStoredDocumentInput } from '@/modules/fleet/domain/ports';
import { mapVehicleDocumentsValue, mapVehicleRecord, vehicleIncludeRelations } from '@/repositories/mappers';

const vehicleOrderBy = {
  createdAt: 'desc',
} satisfies Prisma.VehicleOrderByWithRelationInput;

export const vehiclesRepository = {
  async findMany(page = 1, pageSize = 10) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      prisma.vehicle.findMany({
        skip,
        take: pageSize,
        orderBy: vehicleOrderBy,
        include: vehicleIncludeRelations,
      }),
      prisma.vehicle.count(),
    ]);

    return {
      items: items.map(mapVehicleRecord),
      total,
      page,
      pageSize,
    };
  },

  async findAll() {
    const vehicles = await prisma.vehicle.findMany({
      orderBy: vehicleOrderBy,
      include: vehicleIncludeRelations,
    });

    return vehicles.map(mapVehicleRecord);
  },

  async findUnavailable() {
    const vehicles = await prisma.vehicle.findMany({
      where: {
        status: {
          not: 'ACTIV',
        },
      },
      orderBy: vehicleOrderBy,
      include: vehicleIncludeRelations,
    });

    return vehicles.map(mapVehicleRecord);
  },

  async findById(id: string) {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id },
      include: vehicleIncludeRelations,
    });

    return vehicle ? mapVehicleRecord(vehicle) : null;
  },

  async create(payload: {
    plateNumber: string;
    brand: string;
    model: string;
    year: number;
    vin: string;
    color?: string;
    category: string;
    seats: number;
    kmTotal: number;
    itpExpiry: string;
    rcaExpiry: string;
    revizieExpiry?: string;
    rovinietaExpiry?: string;
    status: string;
  }, db: DatabaseClient = prisma) {
    const vehicle = await db.vehicle.create({
      data: {
        plateNumber: payload.plateNumber,
        brand: payload.brand,
        model: payload.model,
        year: payload.year,
        vin: payload.vin,
        color: payload.color,
        category: payload.category as Prisma.VehicleCreateInput['category'],
        seats: payload.seats,
        kmTotal: payload.kmTotal,
        itpExpiry: new Date(payload.itpExpiry),
        rcaExpiry: new Date(payload.rcaExpiry),
        revizieExpiry: payload.revizieExpiry ? new Date(payload.revizieExpiry) : undefined,
        rovinietaExpiry: payload.rovinietaExpiry ? new Date(payload.rovinietaExpiry) : undefined,
        status: payload.status as Prisma.VehicleCreateInput['status'],
        photos: [],
      },
      include: vehicleIncludeRelations,
    });

    return mapVehicleRecord(vehicle);
  },

  async update(
    id: string,
    payload: Partial<{
      plateNumber: string;
      brand: string;
      model: string;
      year: number;
      vin: string;
      color?: string;
      category: string;
      seats: number;
      kmTotal: number;
      itpExpiry: string;
      rcaExpiry: string;
      revizieExpiry?: string;
      rovinietaExpiry?: string;
      status: string;
    }>,
    db: DatabaseClient = prisma
  ) {
    const vehicle = await db.vehicle.update({
      where: { id },
      data: {
        plateNumber: payload.plateNumber,
        brand: payload.brand,
        model: payload.model,
        year: payload.year,
        vin: payload.vin,
        color: payload.color,
        category: payload.category as Prisma.VehicleUpdateInput['category'],
        seats: payload.seats,
        kmTotal: payload.kmTotal,
        itpExpiry: payload.itpExpiry ? new Date(payload.itpExpiry) : undefined,
        rcaExpiry: payload.rcaExpiry ? new Date(payload.rcaExpiry) : undefined,
        revizieExpiry: payload.revizieExpiry ? new Date(payload.revizieExpiry) : undefined,
        rovinietaExpiry: payload.rovinietaExpiry ? new Date(payload.rovinietaExpiry) : undefined,
        status: payload.status as Prisma.VehicleUpdateInput['status'],
      },
      include: vehicleIncludeRelations,
    });

    return mapVehicleRecord(vehicle);
  },

  async softDelete(id: string, db: DatabaseClient = prisma) {
    const vehicle = await db.vehicle.update({
      where: { id },
      data: {
        status: 'RETRAS',
      },
      include: vehicleIncludeRelations,
    });

    return mapVehicleRecord(vehicle);
  },

  async incrementKm(id: string, distanceKm: number, db: DatabaseClient = prisma) {
    const vehicle = await db.vehicle.update({
      where: { id },
      data: {
        kmTotal: {
          increment: Math.round(distanceKm),
        },
      },
      include: vehicleIncludeRelations,
    });

    return mapVehicleRecord(vehicle);
  },

  async addDocument(id: string, payload: VehicleStoredDocumentInput, db: DatabaseClient = prisma) {
    const existingVehicle = await db.vehicle.findUnique({
      where: { id },
      select: {
        photos: true,
      },
    });

    const existingDocuments = mapVehicleDocumentsValue(existingVehicle?.photos);
    const nextDocuments: NonNullable<VehicleRecord['documents']> = [
      ...existingDocuments,
      {
        id: payload.documentId,
        type: payload.documentType,
        fileName: payload.fileName,
        mimeType: payload.mimeType?.trim() || undefined,
        sizeBytes: payload.sizeBytes,
        issuedAt: payload.issuedAt?.trim() || undefined,
        expiresAt: payload.expiresAt?.trim() || undefined,
        notes: payload.notes?.trim() || undefined,
        storageKey: payload.storageKey,
        downloadUrl: payload.downloadUrl,
        uploadedAt: new Date().toISOString(),
      },
    ];

    const vehicle = await db.vehicle.update({
      where: { id },
      data: {
        photos: nextDocuments as Prisma.InputJsonValue,
      },
      include: vehicleIncludeRelations,
    });

    return mapVehicleRecord(vehicle);
  },

  async findExpiring(withinDays = 30) {
    const threshold = new Date(Date.now() + withinDays * 86_400_000);
    const vehicles = await prisma.vehicle.findMany({
      where: {
        OR: [
          { itpExpiry: { lte: threshold } },
          { rcaExpiry: { lte: threshold } },
        ],
      },
      include: vehicleIncludeRelations,
      orderBy: vehicleOrderBy,
    });

    return vehicles.map(mapVehicleRecord);
  },

  async getStats() {
    const [total, active, inReview] = await Promise.all([
      prisma.vehicle.count(),
      prisma.vehicle.count({ where: { status: 'ACTIV' } }),
      prisma.vehicle.count({ where: { status: 'IN_REVIZIE' } }),
    ]);

    return {
      total,
      active,
      inReview,
    };
  },
};

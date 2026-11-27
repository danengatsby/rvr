import type { Prisma } from '@prisma/client';
import type { DriverRecord } from '@taxi/shared';
import { prisma, type DatabaseClient } from '@/config/database';
import type { DriverStoredAvatarInput, DriverStoredDocumentInput } from '@/modules/drivers/domain/ports';
import { driverIncludeRelations, mapDriverDocumentsValue, mapDriverRecord } from '@/repositories/mappers';
import { encryptSensitiveValue, hashSensitiveValue, isMaskedSensitiveValue } from '@/shared/security/sensitive-data';
import type { DriverStatus } from '@/types/models.types';

const driverOrderBy = {
  createdAt: 'desc',
} satisfies Prisma.DriverOrderByWithRelationInput;

export const driversRepository = {
  async findMany(page = 1, pageSize = 10) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      prisma.driver.findMany({
        skip,
        take: pageSize,
        orderBy: driverOrderBy,
        include: driverIncludeRelations,
      }),
      prisma.driver.count(),
    ]);

    return {
      items: items.map(mapDriverRecord),
      total,
      page,
      pageSize,
    };
  },

  async findAll() {
    const drivers = await prisma.driver.findMany({
      orderBy: driverOrderBy,
      include: driverIncludeRelations,
    });

    return drivers.map(mapDriverRecord);
  },

  async findById(id: string, db: DatabaseClient = prisma) {
    const driver = await db.driver.findUnique({
      where: { id },
      include: driverIncludeRelations,
    });

    return driver ? mapDriverRecord(driver) : null;
  },

  async findByUserId(userId: string, db: DatabaseClient = prisma) {
    const driver = await db.driver.findUnique({
      where: { userId },
      include: driverIncludeRelations,
    });

    return driver ? mapDriverRecord(driver) : null;
  },

  async findAvailableForAllocation(db: DatabaseClient = prisma) {
    const drivers = await db.driver.findMany({
      where: {
        status: 'DISPONIBIL',
        user: {
          is: {
            isActive: true,
          },
        },
        currentVehicle: {
          is: {
            status: 'ACTIV',
          },
        },
      },
      include: driverIncludeRelations,
    });

    return drivers.map(mapDriverRecord);
  },

  async findAvailableForAssignment(id: string, db: DatabaseClient = prisma) {
    const driver = await db.driver.findFirst({
      where: {
        id,
        status: 'DISPONIBIL',
        user: { is: { isActive: true } },
        currentVehicle: { is: { status: 'ACTIV' } },
      },
      include: driverIncludeRelations,
    });

    return driver ? mapDriverRecord(driver) : null;
  },

  async findActiveShiftDriverIds(driverIds: string[], db: DatabaseClient = prisma) {
    if (!driverIds.length) {
      return [];
    }

    const shifts = await db.shift.findMany({
      where: {
        driverId: {
          in: driverIds,
        },
        status: 'ACTIVE',
      },
      select: {
        driverId: true,
      },
      distinct: ['driverId'],
    });

    return shifts.map((shift) => shift.driverId);
  },

  async findExpiringLicenses(withinDays = 30) {
    const threshold = new Date(Date.now() + withinDays * 86_400_000);
    const drivers = await prisma.driver.findMany({
      where: {
        licenseExpiry: {
          lte: threshold,
        },
      },
      include: driverIncludeRelations,
    });

    return drivers.map(mapDriverRecord);
  },

  async update(
    id: string,
    payload: Partial<{
      fullName: string;
      phone: string;
      cnp: string;
      address: string;
      licenseNumber: string;
      licenseCategory: string;
      licenseExpiry: string;
      status: DriverStatus;
      currentVehicleId?: string;
      hiredAt: string;
    }>,
    db: DatabaseClient = prisma
  ) {
    const normalizedCnp =
      payload.cnp === undefined || isMaskedSensitiveValue(payload.cnp) ? undefined : payload.cnp;

    const driver = await db.driver.update({
      where: { id },
      data: {
        fullName: payload.fullName,
        phone: payload.phone,
        cnp: normalizedCnp === undefined ? undefined : encryptSensitiveValue(normalizedCnp),
        cnpHash: normalizedCnp === undefined ? undefined : hashSensitiveValue(normalizedCnp),
        address: payload.address,
        licenseNumber: payload.licenseNumber,
        licenseCategory: payload.licenseCategory,
        licenseExpiry: payload.licenseExpiry ? new Date(payload.licenseExpiry) : undefined,
        status: payload.status,
        currentVehicleId:
          payload.currentVehicleId === undefined
            ? undefined
            : payload.currentVehicleId || null,
        hiredAt: payload.hiredAt ? new Date(payload.hiredAt) : undefined,
      },
      include: driverIncludeRelations,
    });

    return mapDriverRecord(driver);
  },

  async setVehicle(id: string, vehicleId?: string, db: DatabaseClient = prisma) {
    const driver = await db.driver.update({
      where: { id },
      data: {
        currentVehicleId: vehicleId || null,
      },
      include: driverIncludeRelations,
    });

    return mapDriverRecord(driver);
  },

  async setAvailability(id: string, status: DriverStatus, db: DatabaseClient = prisma) {
    const driver = await db.driver.update({
      where: { id },
      data: { status },
      include: driverIncludeRelations,
    });

    return mapDriverRecord(driver);
  },

  async incrementRideStats(id: string, distanceKm: number, db: DatabaseClient = prisma) {
    const driver = await db.driver.update({
      where: { id },
      data: {
        totalRides: {
          increment: 1,
        },
        totalKm: {
          increment: distanceKm,
        },
      },
      include: driverIncludeRelations,
    });

    return mapDriverRecord(driver);
  },

  async setAvatar(id: string, payload: DriverStoredAvatarInput, db: DatabaseClient = prisma) {
    const driver = await db.driver.update({
      where: { id },
      data: {
        avatar: {
          fileName: payload.fileName,
          mimeType: payload.mimeType?.trim() || undefined,
          sizeBytes: payload.sizeBytes,
          storageKey: payload.storageKey,
          downloadUrl: payload.downloadUrl,
          uploadedAt: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
      include: driverIncludeRelations,
    });

    return mapDriverRecord(driver);
  },

  async addDocument(id: string, payload: DriverStoredDocumentInput, db: DatabaseClient = prisma) {
    const existingDriver = await db.driver.findUnique({
      where: { id },
      select: {
        documents: true,
      },
    });

    const existingDocuments = mapDriverDocumentsValue(existingDriver?.documents);
    const nextDocuments: NonNullable<DriverRecord['documents']> = [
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

    const driver = await db.driver.update({
      where: { id },
      data: {
        documents: nextDocuments as Prisma.InputJsonValue,
      },
      include: driverIncludeRelations,
    });

    return mapDriverRecord(driver);
  },
};

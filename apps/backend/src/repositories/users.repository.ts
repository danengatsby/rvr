import { DISPATCH_ACCESS_ROLES } from '@taxi/shared';
import { prisma, type DatabaseClient } from '@/config/database';
import { mapUserRecord, userSelectFields } from '@/repositories/mappers';
import type { UserRole } from '@/types/models.types';

const operationalRoles: UserRole[] = [...DISPATCH_ACCESS_ROLES];

export const usersRepository = {
  async findByEmail(email: string, db: DatabaseClient = prisma) {
    const user = await db.user.findUnique({
      where: { email },
      select: userSelectFields,
    });

    return user ? mapUserRecord(user) : null;
  },

  async findById(id: string, db: DatabaseClient = prisma) {
    const user = await db.user.findUnique({
      where: { id },
      select: userSelectFields,
    });

    return user ? mapUserRecord(user) : null;
  },

  async findOperationalUsers(db: DatabaseClient = prisma) {
    const users = await db.user.findMany({
      where: {
        role: {
          in: operationalRoles,
        },
        isActive: true,
      },
      select: userSelectFields,
    });

    return users.map(mapUserRecord);
  },

  async updateLastLogin(id: string, db: DatabaseClient = prisma) {
    const user = await db.user.update({
      where: { id },
      data: {
        lastLoginAt: new Date(),
      },
      select: userSelectFields,
    });

    return mapUserRecord(user);
  },

  async updatePasswordHash(id: string, passwordHash: string, db: DatabaseClient = prisma) {
    const user = await db.user.update({
      where: { id },
      data: {
        passwordHash,
      },
      select: userSelectFields,
    });

    return mapUserRecord(user);
  },
};

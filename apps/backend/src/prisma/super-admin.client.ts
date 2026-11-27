import { PrismaClient } from '@prisma/client';
import { env } from '@/config/env';

const globalForSuperAdminPrisma = globalThis as typeof globalThis & {
  superAdminPrismaClient?: PrismaClient;
};

export const superAdminPrismaClient =
  globalForSuperAdminPrisma.superAdminPrismaClient ??
  new PrismaClient({
    datasources: {
      db: {
        url: env.DATABASE_URL,
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForSuperAdminPrisma.superAdminPrismaClient = superAdminPrismaClient;
}

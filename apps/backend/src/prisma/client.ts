import { PrismaClient } from '@prisma/client';
import { env } from '@/config/env';

const globalForPrisma = globalThis as typeof globalThis & {
  prismaBaseClient?: PrismaClient;
};

export const prismaBaseClient =
  globalForPrisma.prismaBaseClient ??
  new PrismaClient({
    datasources: {
      db: {
        url: env.DATABASE_URL,
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaBaseClient = prismaBaseClient;
}

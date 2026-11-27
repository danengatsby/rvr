import { Prisma, PrismaClient } from '@prisma/client';
import { prismaBaseClient } from '@/prisma/client';
import { attachAuditLogMiddleware } from '@/prisma/middleware';
import { attachTenantIsolationMiddleware } from '@/prisma/tenant-isolation.middleware';

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
  prismaMiddlewaresAttached?: boolean;
};

export const prisma = globalForPrisma.prisma ?? prismaBaseClient;

if (!globalForPrisma.prismaMiddlewaresAttached) {
  attachTenantIsolationMiddleware(prisma);
  attachAuditLogMiddleware(prisma);
  globalForPrisma.prismaMiddlewaresAttached = true;
}

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type DatabaseClient = PrismaClient | Prisma.TransactionClient;

export const runInTransaction = <T>(callback: (tx: Prisma.TransactionClient) => Promise<T>) => prisma.$transaction(callback);

import type { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '@/config/database';

const auditQuerySchema = z.object({
  action: z.string().trim().min(1).optional(),
  entityType: z.string().trim().min(1).optional(),
  userId: z.string().uuid().optional(),
  search: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const toAuditRecord = (entry: {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  userId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  oldData: Prisma.JsonValue | null;
  newData: Prisma.JsonValue | null;
  createdAt: Date;
  user: { email: string } | null;
}) => ({
  id: entry.id,
  action: entry.action,
  entityType: entry.entityType ?? undefined,
  entityId: entry.entityId ?? undefined,
  userId: entry.userId ?? undefined,
  userEmail: entry.user?.email ?? undefined,
  ipAddress: entry.ipAddress ?? undefined,
  userAgent: entry.userAgent ?? undefined,
  oldData: (entry.oldData as Record<string, unknown> | null) ?? undefined,
  newData: (entry.newData as Record<string, unknown> | null) ?? undefined,
  createdAt: entry.createdAt.toISOString(),
});

export const auditController = {
  async list(request: Request, response: Response, next: NextFunction) {
    try {
      const query = auditQuerySchema.parse(request.query);
      const where: Prisma.AuditLogWhereInput = {};

      if (query.action) {
        where.action = { contains: query.action, mode: 'insensitive' };
      }

      if (query.entityType) {
        where.entityType = { contains: query.entityType, mode: 'insensitive' };
      }

      if (query.userId) {
        where.userId = query.userId;
      }

      if (query.search) {
        where.OR = [
          { action: { contains: query.search, mode: 'insensitive' } },
          { entityType: { contains: query.search, mode: 'insensitive' } },
          { user: { is: { email: { contains: query.search, mode: 'insensitive' } } } },
          ...(uuidPattern.test(query.search) ? [{ entityId: query.search }] : []),
        ];
      }

      const [items, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            user: {
              select: {
                email: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        prisma.auditLog.count({ where }),
      ]);

      response.json({
        data: {
          items: items.map(toAuditRecord),
          total,
          page: query.page,
          pageSize: query.pageSize,
        },
      });
    } catch (error) {
      next(error);
    }
  },
};

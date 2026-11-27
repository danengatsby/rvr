import { ShiftStatus, type Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '@/config/database';
import { ConflictError, DomainValidationError, NotFoundError } from '@/shared/domain/domain.error';

const daysOfWeekSchema = z.array(z.coerce.number().int().min(0).max(6)).min(1).max(7);

const shiftTemplateSchema = z.object({
  name: z.string().min(2).max(140),
  startHour: z.coerce.number().int().min(0).max(23),
  endHour: z.coerce.number().int().min(0).max(23),
  daysOfWeek: daysOfWeekSchema,
  minDrivers: z.coerce.number().int().min(1).max(100).default(1),
});

const shiftSchema = z
  .object({
    driverId: z.string().uuid(),
    vehicleId: z.string().uuid().optional().nullable(),
    templateId: z.string().uuid().optional().nullable(),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    status: z.nativeEnum(ShiftStatus).optional(),
    notes: z.string().max(1000).optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (new Date(value.startTime).getTime() >= new Date(value.endTime).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'Sfârșitul turei trebuie să fie după ora de început.',
      });
    }
  });

const shiftListQuerySchema = z.object({
  driverId: z.string().uuid().optional(),
  status: z.nativeEnum(ShiftStatus).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

const toTemplateRecord = (template: {
  id: string;
  name: string;
  startHour: number;
  endHour: number;
  daysOfWeek: number[];
  minDrivers: number;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: template.id,
  name: template.name,
  startHour: template.startHour,
  endHour: template.endHour,
  daysOfWeek: template.daysOfWeek,
  minDrivers: template.minDrivers,
  createdAt: template.createdAt.toISOString(),
  updatedAt: template.updatedAt.toISOString(),
});

const toShiftRecord = (shift: {
  id: string;
  driverId: string;
  vehicleId: string | null;
  templateId: string | null;
  startTime: Date;
  endTime: Date;
  actualStart: Date | null;
  actualEnd: Date | null;
  status: ShiftStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  driver: { fullName: string };
  vehicle: { plateNumber: string } | null;
  template: { name: string } | null;
}) => ({
  id: shift.id,
  driverId: shift.driverId,
  driverName: shift.driver.fullName,
  vehicleId: shift.vehicleId ?? undefined,
  vehiclePlate: shift.vehicle?.plateNumber ?? undefined,
  templateId: shift.templateId ?? undefined,
  templateName: shift.template?.name ?? undefined,
  startTime: shift.startTime.toISOString(),
  endTime: shift.endTime.toISOString(),
  actualStart: shift.actualStart?.toISOString(),
  actualEnd: shift.actualEnd?.toISOString(),
  status: shift.status,
  notes: shift.notes ?? undefined,
  createdAt: shift.createdAt.toISOString(),
  updatedAt: shift.updatedAt.toISOString(),
});

const buildShiftOverlapWhere = (
  driverId: string,
  vehicleId: string | null | undefined,
  startTime: Date,
  endTime: Date,
  excludeShiftId?: string
): Prisma.ShiftWhereInput => ({
  id: excludeShiftId ? { not: excludeShiftId } : undefined,
  status: {
    in: [ShiftStatus.SCHEDULED, ShiftStatus.ACTIVE],
  },
  OR: [
    {
      driverId,
      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
    ...(vehicleId
      ? [
          {
            vehicleId,
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        ]
      : []),
  ],
});

const resolveShiftRelations = async (payload: z.infer<typeof shiftSchema>) => {
  const [driver, vehicle, template] = await Promise.all([
    prisma.driver.findUnique({
      where: { id: payload.driverId },
      select: {
        id: true,
        currentVehicleId: true,
      },
    }),
    payload.vehicleId
      ? prisma.vehicle.findUnique({
          where: { id: payload.vehicleId },
          select: {
            id: true,
            status: true,
          },
        })
      : Promise.resolve(null),
    payload.templateId
      ? prisma.shiftTemplate.findUnique({
          where: { id: payload.templateId },
          select: {
            id: true,
          },
        })
      : Promise.resolve(null),
  ]);

  if (!driver) {
    throw new NotFoundError('Șoferul selectat nu există.', 'SHIFT_DRIVER_NOT_FOUND');
  }

  if (payload.vehicleId && !vehicle) {
    throw new NotFoundError('Vehiculul selectat nu există.', 'SHIFT_VEHICLE_NOT_FOUND');
  }

  if (vehicle && vehicle.status !== 'ACTIV') {
    throw new DomainValidationError('Vehiculul selectat nu este activ pentru programare.');
  }

  if (payload.templateId && !template) {
    throw new NotFoundError('Template-ul de tură nu există.', 'SHIFT_TEMPLATE_NOT_FOUND');
  }

  return {
    driver,
    vehicleId: payload.vehicleId ?? driver.currentVehicleId ?? null,
  };
};

export const shiftsController = {
  async listTemplates(_request: Request, response: Response, next: NextFunction) {
    try {
      const templates = await prisma.shiftTemplate.findMany({
        orderBy: [{ startHour: 'asc' }, { name: 'asc' }],
      });

      response.json({
        data: templates.map(toTemplateRecord),
      });
    } catch (error) {
      next(error);
    }
  },

  async createTemplate(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = shiftTemplateSchema.parse(request.body);
      const template = await prisma.shiftTemplate.create({
        data: payload,
      });

      response.status(201).json({
        data: toTemplateRecord(template),
      });
    } catch (error) {
      next(error);
    }
  },

  async list(request: Request, response: Response, next: NextFunction) {
    try {
      const query = shiftListQuerySchema.parse(request.query);
      const where: Prisma.ShiftWhereInput = {
        driverId: query.driverId,
        status: query.status,
        startTime: query.startDate ? { gte: new Date(query.startDate) } : undefined,
        endTime: query.endDate ? { lte: new Date(query.endDate) } : undefined,
      };

      const shifts = await prisma.shift.findMany({
        where,
        orderBy: [{ startTime: 'desc' }, { createdAt: 'desc' }],
        include: {
          driver: {
            select: {
              fullName: true,
            },
          },
          vehicle: {
            select: {
              plateNumber: true,
            },
          },
          template: {
            select: {
              name: true,
            },
          },
        },
      });

      response.json({
        data: shifts.map(toShiftRecord),
      });
    } catch (error) {
      next(error);
    }
  },

  async create(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = shiftSchema.parse(request.body);
      const startTime = new Date(payload.startTime);
      const endTime = new Date(payload.endTime);
      const relations = await resolveShiftRelations(payload);

      const overlappingShift = await prisma.shift.findFirst({
        where: buildShiftOverlapWhere(payload.driverId, relations.vehicleId, startTime, endTime),
        select: { id: true },
      });

      if (overlappingShift) {
        throw new ConflictError('Există deja o tură suprapusă pentru șofer sau vehicul.', 'SHIFT_OVERLAP');
      }

      const shift = await prisma.shift.create({
        data: {
          driverId: payload.driverId,
          vehicleId: relations.vehicleId,
          templateId: payload.templateId ?? null,
          startTime,
          endTime,
          status: payload.status ?? ShiftStatus.SCHEDULED,
          notes: payload.notes ?? null,
        },
        include: {
          driver: { select: { fullName: true } },
          vehicle: { select: { plateNumber: true } },
          template: { select: { name: true } },
        },
      });

      response.status(201).json({
        data: toShiftRecord(shift),
      });
    } catch (error) {
      next(error);
    }
  },

  async update(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = shiftSchema.parse(request.body);
      const existingShift = await prisma.shift.findUnique({
        where: { id: request.params.id },
        select: {
          id: true,
          status: true,
        },
      });

      if (!existingShift) {
        throw new NotFoundError('Tura nu există.', 'SHIFT_NOT_FOUND');
      }

      const startTime = new Date(payload.startTime);
      const endTime = new Date(payload.endTime);
      const relations = await resolveShiftRelations(payload);
      const overlappingShift = await prisma.shift.findFirst({
        where: buildShiftOverlapWhere(payload.driverId, relations.vehicleId, startTime, endTime, request.params.id),
        select: { id: true },
      });

      if (overlappingShift) {
        throw new ConflictError('Există deja o tură suprapusă pentru șofer sau vehicul.', 'SHIFT_OVERLAP');
      }

      const shift = await prisma.shift.update({
        where: { id: request.params.id },
        data: {
          driverId: payload.driverId,
          vehicleId: relations.vehicleId,
          templateId: payload.templateId ?? null,
          startTime,
          endTime,
          status: payload.status ?? existingShift.status,
          notes: payload.notes ?? null,
        },
        include: {
          driver: { select: { fullName: true } },
          vehicle: { select: { plateNumber: true } },
          template: { select: { name: true } },
        },
      });

      response.json({
        data: toShiftRecord(shift),
      });
    } catch (error) {
      next(error);
    }
  },

  async remove(request: Request, response: Response, next: NextFunction) {
    try {
      const shift = await prisma.shift.findUnique({
        where: { id: request.params.id },
        select: {
          id: true,
          status: true,
        },
      });

      if (!shift) {
        throw new NotFoundError('Tura nu există.', 'SHIFT_NOT_FOUND');
      }

      if (shift.status === ShiftStatus.ACTIVE || shift.status === ShiftStatus.COMPLETED) {
        throw new DomainValidationError('Tura activă sau finalizată nu poate fi ștearsă.');
      }

      await prisma.shift.delete({
        where: { id: request.params.id },
      });

      response.json({
        data: { ok: true },
      });
    } catch (error) {
      next(error);
    }
  },

  async checkIn(request: Request, response: Response, next: NextFunction) {
    try {
      const shift = await prisma.shift.findUnique({
        where: { id: request.params.id },
        select: {
          id: true,
          status: true,
          actualStart: true,
        },
      });

      if (!shift) {
        throw new NotFoundError('Tura nu există.', 'SHIFT_NOT_FOUND');
      }

      if (shift.status !== ShiftStatus.SCHEDULED) {
        throw new DomainValidationError('Doar turele programate pot fi pornite.');
      }

      const updatedShift = await prisma.shift.update({
        where: { id: request.params.id },
        data: {
          status: ShiftStatus.ACTIVE,
          actualStart: shift.actualStart ?? new Date(),
        },
        include: {
          driver: { select: { fullName: true } },
          vehicle: { select: { plateNumber: true } },
          template: { select: { name: true } },
        },
      });

      response.json({
        data: toShiftRecord(updatedShift),
      });
    } catch (error) {
      next(error);
    }
  },

  async checkOut(request: Request, response: Response, next: NextFunction) {
    try {
      const shift = await prisma.shift.findUnique({
        where: { id: request.params.id },
        select: {
          id: true,
          status: true,
          actualStart: true,
        },
      });

      if (!shift) {
        throw new NotFoundError('Tura nu există.', 'SHIFT_NOT_FOUND');
      }

      if (shift.status !== ShiftStatus.ACTIVE) {
        throw new DomainValidationError('Doar turele active pot fi închise.');
      }

      const updatedShift = await prisma.shift.update({
        where: { id: request.params.id },
        data: {
          status: ShiftStatus.COMPLETED,
          actualStart: shift.actualStart ?? new Date(),
          actualEnd: new Date(),
        },
        include: {
          driver: { select: { fullName: true } },
          vehicle: { select: { plateNumber: true } },
          template: { select: { name: true } },
        },
      });

      response.json({
        data: toShiftRecord(updatedShift),
      });
    } catch (error) {
      next(error);
    }
  },
};

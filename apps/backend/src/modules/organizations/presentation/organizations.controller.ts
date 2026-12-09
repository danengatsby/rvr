import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { organizationsService } from '@/modules/organizations/organizations.service';

const timezoneSchema = z.string().trim().min(1).max(64).refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Fusul orar trebuie să fie un identificator IANA valid.');

const organizationCreateSchema = z.object({
  name: z.string().min(2).max(255),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug-ul poate conține doar litere mici, cifre și cratimă.'),
  timezone: timezoneSchema.optional(),
  plan: z.enum(['BASIC', 'PRO', 'ENTERPRISE']).default('PRO'),
  billingEmail: z.string().email().optional(),
  settings: z.record(z.any()).optional(),
});

const organizationUpdateSchema = organizationCreateSchema.partial();

export const organizationsController = {
  async list(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await organizationsService.listOrganizations(),
      });
    } catch (error) {
      next(error);
    }
  },

  async create(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await organizationsService.createOrganization(organizationCreateSchema.parse(request.body)),
      });
    } catch (error) {
      next(error);
    }
  },

  async getById(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await organizationsService.getOrganizationById(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async update(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await organizationsService.updateOrganization(request.params.id, organizationUpdateSchema.parse(request.body)),
      });
    } catch (error) {
      next(error);
    }
  },

  async suspend(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await organizationsService.suspendOrganization(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async remove(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await organizationsService.archiveOrganization(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async stats(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await organizationsService.getOrganizationStats(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },
};

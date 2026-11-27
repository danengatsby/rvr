import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { billingService } from '@/modules/billing/billing.service';

const corporateAccountCreateSchema = z.object({
  name: z.string().trim().min(2).max(255),
  vatNumber: z.string().trim().min(2).max(50),
  address: z.string().trim().min(5),
  email: z.string().trim().email(),
  invoiceEmail: z.string().trim().email(),
  paymentTerms: z.coerce.number().int().positive().max(365).optional(),
});

const issueInvoiceSchema = z.object({
  rideId: z.string().uuid(),
});

export const billingController = {
  async listCorporateAccounts(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await billingService.listCorporateAccounts(),
      });
    } catch (error) {
      next(error);
    }
  },

  async createCorporateAccount(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await billingService.createCorporateAccount(corporateAccountCreateSchema.parse(request.body)),
      });
    } catch (error) {
      next(error);
    }
  },

  async listInvoices(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await billingService.listInvoices(),
      });
    } catch (error) {
      next(error);
    }
  },

  async issueInvoice(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = issueInvoiceSchema.parse(request.body);

      response.status(201).json({
        data: await billingService.issueInvoiceForRide(payload.rideId),
      });
    } catch (error) {
      next(error);
    }
  },
};

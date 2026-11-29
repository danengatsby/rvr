import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { phoneOrderClientService } from '@/modules/dispatch/application/services/phone-order-client.service';
import { createGetDispatchOverviewQuery } from '@/modules/dispatch/application/queries/get-dispatch-overview.query';
import { dispatchOverviewRepositoryAdapter } from '@/modules/dispatch/infrastructure/repositories/dispatch-overview.repository.adapter';

const getDispatchOverviewQuery = createGetDispatchOverviewQuery(dispatchOverviewRepositoryAdapter);

const clientLookupQuerySchema = z.object({
  phone: z.string().trim().min(6).max(25),
});

export const dispatchController = {
  async overview(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getDispatchOverviewQuery.execute() });
    } catch (error) {
      next(error);
    }
  },

  async clientLookup(request: Request, response: Response, next: NextFunction) {
    try {
      const { phone } = clientLookupQuerySchema.parse(request.query);
      response.json({ data: await phoneOrderClientService.lookup(phone) });
    } catch (error) {
      next(error);
    }
  },
};

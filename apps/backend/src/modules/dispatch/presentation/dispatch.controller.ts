import type { NextFunction, Request, Response } from 'express';
import { createGetDispatchOverviewQuery } from '@/modules/dispatch/application/queries/get-dispatch-overview.query';
import { dispatchOverviewRepositoryAdapter } from '@/modules/dispatch/infrastructure/repositories/dispatch-overview.repository.adapter';

const getDispatchOverviewQuery = createGetDispatchOverviewQuery(dispatchOverviewRepositoryAdapter);

export const dispatchController = {
  async overview(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getDispatchOverviewQuery.execute() });
    } catch (error) {
      next(error);
    }
  },
};

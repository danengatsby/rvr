import type { PlanType } from '@prisma/client';
import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  userId?: string;
  clientId?: string;
  ipAddress?: string;
  userAgent?: string;
  organizationId?: string;
  organizationSlug?: string;
  organizationPlan?: PlanType;
};

const requestContextStorage = new AsyncLocalStorage<RequestContext>();

export const runWithRequestContext = <T>(context: RequestContext, callback: () => T) =>
  requestContextStorage.run(context, callback);

export const getRequestContext = () => requestContextStorage.getStore();

export const updateRequestContext = (partialContext: Partial<RequestContext>) => {
  const currentContext = requestContextStorage.getStore();

  if (!currentContext) {
    return;
  }

  Object.assign(currentContext, partialContext);
};

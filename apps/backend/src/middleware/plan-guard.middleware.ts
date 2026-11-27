import type { PlanType } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { getTenantContext } from '@/middleware/tenant.middleware';

export const hasRequiredPlan = (currentPlan: PlanType, allowedPlans: readonly PlanType[]) =>
  allowedPlans.includes(currentPlan);

export const resolveRequestPlan = (request: Request) => request.tenant?.plan ?? getTenantContext()?.plan;

export const requirePlan =
  (...allowedPlans: PlanType[]) =>
  (request: Request, response: Response, next: NextFunction) => {
    const currentPlan = resolveRequestPlan(request);

    if (!currentPlan || !hasRequiredPlan(currentPlan, allowedPlans)) {
      response.status(403).json({
        error: 'Feature not available on current plan',
        requiredPlan: allowedPlans[0] ?? null,
        currentPlan: currentPlan ?? null,
      });
      return;
    }

    next();
  };

import type { PropsWithChildren, ReactNode } from 'react';
import type { PlanType } from '@taxi/shared';
import { useSessionAccess } from '@/hooks/useSessionAccess';

type PlanGuardProps = PropsWithChildren<{
  allowedPlans: readonly PlanType[];
  fallback: ReactNode;
}>;

export const PlanGuard = ({ allowedPlans, fallback, children }: PlanGuardProps) => {
  const { hasAccessToPlans } = useSessionAccess();

  if (!hasAccessToPlans(allowedPlans)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

import type { PropsWithChildren, ReactNode } from 'react';
import type { UserRole } from '@/types/auth.types';
import { useSessionAccess } from '@/hooks/useSessionAccess';

type RoleGuardProps = PropsWithChildren<{
  allowedRoles: readonly UserRole[];
  fallback: ReactNode;
}>;

export const RoleGuard = ({ allowedRoles, fallback, children }: RoleGuardProps) => {
  const { hasAccessToRoles } = useSessionAccess();

  if (!hasAccessToRoles(allowedRoles)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

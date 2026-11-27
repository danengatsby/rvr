import type { PlanType } from '@taxi/shared';
import type { AuthUser, UserRole } from '@/types/auth.types';
import { PREMIUM_REPORT_PLANS, hasPlanAccess, resolveOrganizationPlan } from '@/utils/planAccess';
import {
  DRIVER_REVIEW_ROLES,
  OPERATIONS_AUDIT_ROLES,
  OPERATIONS_SHIFT_MANAGER_ROLES,
  hasRoleAccess,
} from '@/utils/roleAccess';

export type SessionAccessRequirements = {
  requiredPlans?: readonly PlanType[];
  requiredRoles?: readonly UserRole[];
};

type SessionAccessUser = Pick<AuthUser, 'role' | 'organizationPlan'> | null | undefined;

export const resolveSessionAccess = (user: SessionAccessUser) => {
  const role = user?.role;
  const organizationPlan = user?.organizationPlan;
  const hasAccessToPlans = (allowedPlans: readonly PlanType[]) => hasPlanAccess(organizationPlan, allowedPlans);
  const hasAccessToRoles = (allowedRoles: readonly UserRole[]) => hasRoleAccess(role, allowedRoles);
  const hasAccess = ({ requiredPlans, requiredRoles }: SessionAccessRequirements) =>
    (!requiredPlans || hasAccessToPlans(requiredPlans)) &&
    (!requiredRoles || hasAccessToRoles(requiredRoles));

  return {
    role,
    organizationPlan,
    resolvedOrganizationPlan: resolveOrganizationPlan(organizationPlan),
    sessionBadgeLabel: [role, organizationPlan].filter(Boolean).join(' • ') || 'ADMIN',
    hasAccess,
    hasAccessToPlans,
    hasAccessToRoles,
    hasPremiumReportsAccess: hasAccessToPlans(PREMIUM_REPORT_PLANS),
    canReviewDrivers: hasAccessToRoles(DRIVER_REVIEW_ROLES),
    canManageDriverLifecycle: hasAccessToRoles(DRIVER_REVIEW_ROLES),
    canViewOperationsAudit: hasAccessToRoles(OPERATIONS_AUDIT_ROLES),
    canManageOperationsShifts: hasAccessToRoles(OPERATIONS_SHIFT_MANAGER_ROLES),
  };
};

import { ADMIN_COMPATIBLE_ROLES, REPORT_VIEWER_ROLES } from '@taxi/shared';
import type { AuthUser, UserRole } from '@/types/auth.types';

const roleCompatibilityMap: Record<UserRole, readonly UserRole[]> = {
  SUPER_ADMIN: ['SUPER_ADMIN'],
  ADMIN: ADMIN_COMPATIBLE_ROLES,
  ORG_ADMIN: ADMIN_COMPATIBLE_ROLES,
  DISPATCHER: ['DISPATCHER'],
  FLEET_MANAGER: ['FLEET_MANAGER'],
  READ_ONLY: ['READ_ONLY'],
  DRIVER: ['DRIVER'],
};

export const DISPATCH_ROUTE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'DISPATCHER'] as const satisfies readonly UserRole[];
export const RIDES_ROUTE_ROLES = DISPATCH_ROUTE_ROLES;
export const FLEET_ROUTE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'DISPATCHER', 'FLEET_MANAGER'] as const satisfies readonly UserRole[];
export const DRIVERS_ROUTE_ROLES = FLEET_ROUTE_ROLES;
export const OPERATIONS_ROUTE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER', 'READ_ONLY'] as const satisfies readonly UserRole[];
export const OPERATIONS_AUDIT_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN'] as const satisfies readonly UserRole[];
export const OPERATIONS_SHIFT_MANAGER_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN', 'FLEET_MANAGER'] as const satisfies readonly UserRole[];
export const REPORTS_ROUTE_ROLES = REPORT_VIEWER_ROLES;
export const DRIVER_REVIEW_ROLES = ['SUPER_ADMIN', 'ADMIN'] as const satisfies readonly UserRole[];
export const TENANT_SETTINGS_ROUTE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ORG_ADMIN'] as const satisfies readonly UserRole[];
export const SAAS_OVERVIEW_ROUTE_ROLES = ['SUPER_ADMIN'] as const satisfies readonly UserRole[];

export const hasRoleAccess = (role: UserRole | null | undefined, allowedRoles: readonly UserRole[]) =>
  Boolean(role && allowedRoles.some((allowedRole) => roleCompatibilityMap[allowedRole]?.includes(role)));

export const canAccessRoles = (user: Pick<AuthUser, 'role'> | null | undefined, allowedRoles: readonly UserRole[]) =>
  hasRoleAccess(user?.role, allowedRoles);

export const getRoleLockedMessage = (featureLabel: string) => `Rolul curent nu poate accesa ${featureLabel}.`;

export const getRoleAccessStatusMessage = (role: UserRole | null | undefined) =>
  role
    ? `Rolul curent este ${role}. Solicită permisiuni suplimentare pentru a accesa acest modul.`
    : 'Sesiunea curentă nu include un rol valid pentru acest modul.';

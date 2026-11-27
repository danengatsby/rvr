import { ADMIN_COMPATIBLE_ROLES } from '@taxi/shared';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@/types/models.types';

const roleCompatibilityMap: Record<UserRole, readonly UserRole[]> = {
  SUPER_ADMIN: ['SUPER_ADMIN'],
  ADMIN: ADMIN_COMPATIBLE_ROLES,
  ORG_ADMIN: ADMIN_COMPATIBLE_ROLES,
  DISPATCHER: ['DISPATCHER'],
  FLEET_MANAGER: ['FLEET_MANAGER'],
  READ_ONLY: ['READ_ONLY'],
  DRIVER: ['DRIVER'],
};

export const hasRequiredRole = (currentRole: UserRole, allowedRoles: readonly UserRole[]) =>
  allowedRoles.some((allowedRole) => roleCompatibilityMap[allowedRole]?.includes(currentRole));

export const requireRoles =
  (...allowedRoles: UserRole[]) =>
  (request: Request, response: Response, next: NextFunction) => {
    if (!request.user || !hasRequiredRole(request.user.role, allowedRoles)) {
      response.status(403).json({ message: 'Insufficient permissions' });
      return;
    }

    next();
  };

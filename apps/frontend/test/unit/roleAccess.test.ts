import { describe, expect, it } from 'vitest';
import {
  DISPATCH_ROUTE_ROLES,
  DRIVER_REVIEW_ROLES,
  FLEET_ROUTE_ROLES,
  getRoleAccessStatusMessage,
  getRoleLockedMessage,
  hasRoleAccess,
  OPERATIONS_AUDIT_ROLES,
  OPERATIONS_SHIFT_MANAGER_ROLES,
  OPERATIONS_ROUTE_ROLES,
  REPORTS_ROUTE_ROLES,
} from '@/utils/roleAccess';

describe('role access helpers', () => {
  it('matches admin-compatible roles like the backend middleware', () => {
    expect(hasRoleAccess('ORG_ADMIN', DISPATCH_ROUTE_ROLES)).toBe(true);
    expect(hasRoleAccess('ORG_ADMIN', FLEET_ROUTE_ROLES)).toBe(true);
    expect(hasRoleAccess('ORG_ADMIN', DRIVER_REVIEW_ROLES)).toBe(true);
  });

  it('distinguishes read-only access between operations and dispatch modules', () => {
    expect(hasRoleAccess('READ_ONLY', OPERATIONS_ROUTE_ROLES)).toBe(true);
    expect(hasRoleAccess('READ_ONLY', REPORTS_ROUTE_ROLES)).toBe(true);
    expect(hasRoleAccess('READ_ONLY', DISPATCH_ROUTE_ROLES)).toBe(false);
    expect(hasRoleAccess('READ_ONLY', OPERATIONS_SHIFT_MANAGER_ROLES)).toBe(false);
    expect(hasRoleAccess('READ_ONLY', OPERATIONS_AUDIT_ROLES)).toBe(false);
  });

  it('builds user-facing access messages', () => {
    expect(getRoleLockedMessage('modulul de dispecerat')).toBe('Rolul curent nu poate accesa modulul de dispecerat.');
    expect(getRoleAccessStatusMessage('FLEET_MANAGER')).toBe(
      'Rolul curent este FLEET_MANAGER. Solicită permisiuni suplimentare pentru a accesa acest modul.'
    );
  });
});

import { describe, expect, it } from 'vitest';
import { hasRequiredRole } from '@/modules/auth/rbac.middleware';

describe('rbac middleware compatibility', () => {
  it('treats ADMIN and ORG_ADMIN as equivalent during the compatibility phase', () => {
    expect(hasRequiredRole('ORG_ADMIN', ['ADMIN'])).toBe(true);
    expect(hasRequiredRole('ADMIN', ['ORG_ADMIN'])).toBe(true);
  });

  it('does not grant unrelated roles when only admin-compatible roles are allowed', () => {
    expect(hasRequiredRole('DISPATCHER', ['ADMIN'])).toBe(false);
    expect(hasRequiredRole('READ_ONLY', ['ORG_ADMIN'])).toBe(false);
  });

  it('keeps exact matching for non-aliased roles', () => {
    expect(hasRequiredRole('FLEET_MANAGER', ['FLEET_MANAGER'])).toBe(true);
    expect(hasRequiredRole('DRIVER', ['DISPATCHER'])).toBe(false);
  });
});

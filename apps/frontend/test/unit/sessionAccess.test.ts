import { describe, expect, it } from 'vitest';
import { PREMIUM_REPORT_PLANS } from '@/utils/planAccess';
import { resolveSessionAccess } from '@/utils/sessionAccess';
import { DISPATCH_ROUTE_ROLES, OPERATIONS_ROUTE_ROLES } from '@/utils/roleAccess';

describe('session access helpers', () => {
  it('derives premium and administrative capabilities from the authenticated session', () => {
    const access = resolveSessionAccess({
      role: 'ORG_ADMIN',
      organizationPlan: 'PRO',
    });

    expect(access.resolvedOrganizationPlan).toBe('PRO');
    expect(access.sessionBadgeLabel).toBe('ORG_ADMIN • PRO');
    expect(access.hasPremiumReportsAccess).toBe(true);
    expect(access.canReviewDrivers).toBe(true);
    expect(access.canManageDriverLifecycle).toBe(true);
    expect(access.canViewOperationsAudit).toBe(true);
    expect(access.canManageOperationsShifts).toBe(true);
    expect(access.hasAccessToPlans(PREMIUM_REPORT_PLANS)).toBe(true);
    expect(access.hasAccess({ requiredRoles: OPERATIONS_ROUTE_ROLES, requiredPlans: PREMIUM_REPORT_PLANS })).toBe(true);
  });

  it('keeps read-only users inside allowed modules without granting premium or write actions', () => {
    const access = resolveSessionAccess({
      role: 'READ_ONLY',
      organizationPlan: 'BASIC',
    });

    expect(access.sessionBadgeLabel).toBe('READ_ONLY • BASIC');
    expect(access.hasPremiumReportsAccess).toBe(false);
    expect(access.canReviewDrivers).toBe(false);
    expect(access.canViewOperationsAudit).toBe(false);
    expect(access.canManageOperationsShifts).toBe(false);
    expect(access.hasAccess({ requiredRoles: OPERATIONS_ROUTE_ROLES })).toBe(true);
    expect(access.hasAccess({ requiredRoles: DISPATCH_ROUTE_ROLES })).toBe(false);
  });

  it('falls back deterministically when the session is missing role or plan data', () => {
    const access = resolveSessionAccess(null);

    expect(access.resolvedOrganizationPlan).toBe('BASIC');
    expect(access.sessionBadgeLabel).toBe('ADMIN');
    expect(access.hasPremiumReportsAccess).toBe(false);
    expect(access.hasAccess({ requiredPlans: PREMIUM_REPORT_PLANS })).toBe(false);
    expect(access.hasAccess({ requiredRoles: OPERATIONS_ROUTE_ROLES })).toBe(false);
  });
});

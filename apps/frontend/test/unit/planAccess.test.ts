import { describe, expect, it } from 'vitest';
import {
  PREMIUM_REPORT_PLANS,
  canAccessPremiumReports,
  formatAllowedPlansLabel,
  getPlanLockedMessage,
  getPlanRequirementTooltip,
  getPremiumReportsUpgradeMessage,
  hasPlanAccess,
  resolveOrganizationPlan,
} from '@/utils/planAccess';

describe('plan access helpers', () => {
  it('checks plan membership against the allowed plan list', () => {
    expect(hasPlanAccess('PRO', PREMIUM_REPORT_PLANS)).toBe(true);
    expect(hasPlanAccess('ENTERPRISE', PREMIUM_REPORT_PLANS)).toBe(true);
    expect(hasPlanAccess('BASIC', PREMIUM_REPORT_PLANS)).toBe(false);
    expect(hasPlanAccess(undefined, PREMIUM_REPORT_PLANS)).toBe(false);
  });

  it('detects premium reports access from the authenticated user session', () => {
    expect(canAccessPremiumReports({ organizationPlan: 'PRO' })).toBe(true);
    expect(canAccessPremiumReports({ organizationPlan: 'ENTERPRISE' })).toBe(true);
    expect(canAccessPremiumReports({ organizationPlan: 'BASIC' })).toBe(false);
    expect(canAccessPremiumReports(null)).toBe(false);
  });

  it('formats allowed plan labels for UI copy', () => {
    expect(formatAllowedPlansLabel(PREMIUM_REPORT_PLANS)).toBe('PRO / ENTERPRISE');
  });

  it('falls back to BASIC when the session has no explicit organization plan', () => {
    expect(resolveOrganizationPlan('ENTERPRISE')).toBe('ENTERPRISE');
    expect(resolveOrganizationPlan(undefined)).toBe('BASIC');
    expect(resolveOrganizationPlan(null)).toBe('BASIC');
  });

  it('builds consistent copy for locked premium actions', () => {
    expect(getPlanRequirementTooltip()).toBe('Disponibil pe planurile PRO / ENTERPRISE');
    expect(getPlanLockedMessage('Exportul PDF')).toBe('Exportul PDF este disponibil pe planurile PRO / ENTERPRISE.');
    expect(getPremiumReportsUpgradeMessage('BASIC')).toBe(
      'Planul organizației curente este BASIC. Upgrade-ul de plan activează analiticele și exporturile PDF.'
    );
  });
});

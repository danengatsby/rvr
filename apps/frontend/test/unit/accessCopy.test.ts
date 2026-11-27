import { describe, expect, it } from 'vitest';
import {
  getPremiumFeatureLabel,
  getPremiumFeatureLockedMessage,
  getRoleFeatureLabel,
  getRoleFeatureLockedMessage,
} from '@/utils/accessCopy';

describe('access copy helpers', () => {
  it('keeps premium feature labels and lock messages in one place', () => {
    expect(getPremiumFeatureLabel('driversPdfExport')).toBe('Exporturile PDF pentru șoferi');
    expect(getPremiumFeatureLockedMessage('vehiclePdfReport')).toBe(
      'Raportul PDF al vehiculului este disponibil pe planurile PRO / ENTERPRISE.'
    );
  });

  it('keeps role-based feature labels and lock messages in one place', () => {
    expect(getRoleFeatureLabel('driverLifecycle')).toBe('acțiunile administrative asupra șoferilor');
    expect(getRoleFeatureLockedMessage('auditLog')).toBe('Rolul curent nu poate accesa jurnalul de audit.');
  });
});

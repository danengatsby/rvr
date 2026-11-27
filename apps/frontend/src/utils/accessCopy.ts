import { getPlanLockedMessage } from '@/utils/planAccess';
import { getRoleLockedMessage } from '@/utils/roleAccess';

export const premiumFeatureLabels = {
  driversPdfExport: 'Exporturile PDF pentru șoferi',
  driverPdfReport: 'Fișa PDF a șoferului',
  fleetPdfExport: 'Exporturile PDF pentru flotă',
  vehiclePdfReport: 'Raportul PDF al vehiculului',
  reportPdfExport: 'Exportul PDF',
} as const;

export const roleFeatureLabels = {
  driverLifecycle: 'acțiunile administrative asupra șoferilor',
  driverReview: 'revizia administrativă a șoferilor',
  shiftEditing: 'modificarea turelor',
  auditLog: 'jurnalul de audit',
} as const;

export type PremiumFeatureLabelKey = keyof typeof premiumFeatureLabels;
export type RoleFeatureLabelKey = keyof typeof roleFeatureLabels;

export const getPremiumFeatureLabel = (feature: PremiumFeatureLabelKey) => premiumFeatureLabels[feature];

export const getPremiumFeatureLockedMessage = (feature: PremiumFeatureLabelKey) =>
  getPlanLockedMessage(getPremiumFeatureLabel(feature));

export const getRoleFeatureLabel = (feature: RoleFeatureLabelKey) => roleFeatureLabels[feature];

export const getRoleFeatureLockedMessage = (feature: RoleFeatureLabelKey) =>
  getRoleLockedMessage(getRoleFeatureLabel(feature));

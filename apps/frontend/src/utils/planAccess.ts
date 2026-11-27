import type { PlanType } from '@taxi/shared';
import type { AuthUser } from '@/types/auth.types';

export const PREMIUM_REPORT_PLANS = ['PRO', 'ENTERPRISE'] as const satisfies readonly PlanType[];

export const hasPlanAccess = (plan: PlanType | null | undefined, allowedPlans: readonly PlanType[]) =>
  Boolean(plan && allowedPlans.includes(plan));

export const canAccessPremiumReports = (user?: Pick<AuthUser, 'organizationPlan'> | null) =>
  hasPlanAccess(user?.organizationPlan, PREMIUM_REPORT_PLANS);

export const resolveOrganizationPlan = (plan: PlanType | null | undefined): PlanType => plan ?? 'BASIC';

export const formatAllowedPlansLabel = (plans: readonly PlanType[]) => plans.join(' / ');

export const getPlanRequirementTooltip = (plans: readonly PlanType[] = PREMIUM_REPORT_PLANS) =>
  `Disponibil pe planurile ${formatAllowedPlansLabel(plans)}`;

export const getPlanLockedMessage = (featureLabel: string, plans: readonly PlanType[] = PREMIUM_REPORT_PLANS) =>
  `${featureLabel} este disponibil pe planurile ${formatAllowedPlansLabel(plans)}.`;

export const getPremiumReportsUpgradeMessage = (plan: PlanType | null | undefined) =>
  `Planul organizației curente este ${resolveOrganizationPlan(plan)}. Upgrade-ul de plan activează analiticele și exporturile PDF.`;

import type { ComponentProps } from 'react';
import { PageHeader } from '@/app/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { getPlanLockedMessage, getPlanRequirementTooltip, getPremiumReportsUpgradeMessage } from '@/utils/planAccess';
import { getRoleAccessStatusMessage } from '@/utils/roleAccess';

type AccessNoticeProps = {
  message: string;
  tone?: 'muted' | 'error' | 'empty';
  className?: string;
};

const accessNoticeToneClassNames: Record<NonNullable<AccessNoticeProps['tone']>, string> = {
  muted: 'muted',
  error: 'field-error',
  empty: 'empty-state',
};

export const AccessNotice = ({ message, tone = 'muted', className = '' }: AccessNoticeProps) => (
  <div className={`${className} ${accessNoticeToneClassNames[tone]}`.trim()}>{message}</div>
);

type PremiumFeatureButtonProps = Omit<ComponentProps<typeof Button>, 'children'> & {
  hasAccess: boolean;
  idleLabel: string;
  busyLabel?: string;
  lockedLabel?: string;
  isBusy?: boolean;
  lockedTitle?: string;
};

export const PremiumFeatureButton = ({
  hasAccess,
  idleLabel,
  busyLabel,
  lockedLabel = 'Premium',
  isBusy = false,
  lockedTitle = getPlanRequirementTooltip(),
  disabled,
  title,
  ...props
}: PremiumFeatureButtonProps) => (
  <Button
    {...props}
    disabled={!hasAccess || isBusy || disabled}
    title={hasAccess ? title : lockedTitle}
  >
    {!hasAccess ? lockedLabel : isBusy ? busyLabel ?? idleLabel : idleLabel}
  </Button>
);

type AccessFallbackPageProps = {
  title: string;
  description: string;
  cardTitle: string;
  cardDescription: string;
  message: string;
};

export const AccessFallbackPage = ({
  title,
  description,
  cardTitle,
  cardDescription,
  message,
}: AccessFallbackPageProps) => (
  <PageHeader title={title} description={description}>
    <Card title={cardTitle} description={cardDescription}>
      <AccessNotice tone="empty" message={message} />
    </Card>
  </PageHeader>
);

type RoleAccessFallbackPageProps = {
  title: string;
  description: string;
};

export const RoleAccessFallbackPage = ({ title, description }: RoleAccessFallbackPageProps) => {
  const { role } = useSessionAccess();

  return (
    <AccessFallbackPage
      title={title}
      description={description}
      cardTitle="Acces restricționat"
      cardDescription="Rolul contului curent nu are acces la acest modul."
      message={getRoleAccessStatusMessage(role)}
    />
  );
};

type PlanAccessFallbackPageProps = {
  title: string;
  description: string;
  featureLabel?: string;
  cardTitle?: string;
};

export const PlanAccessFallbackPage = ({
  title,
  description,
  featureLabel = 'Acest modul',
  cardTitle = 'Acces premium',
}: PlanAccessFallbackPageProps) => {
  const { organizationPlan } = useSessionAccess();

  return (
    <AccessFallbackPage
      title={title}
      description={description}
      cardTitle={cardTitle}
      cardDescription={getPlanLockedMessage(featureLabel)}
      message={getPremiumReportsUpgradeMessage(organizationPlan)}
    />
  );
};

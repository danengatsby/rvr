import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/app/layout/PageHeader';
import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { getAppPageRouteMetaById, buildDocumentTitle } from '@/app/router/routeMeta';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type {
  SuperAdminCommercialUpdateInput,
  SuperAdminSubscriptionPreviewInput,
  SuperAdminSubscriptionSyncInput,
} from '@taxi/shared';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: 0,
  }).format(value);

const formatSignedCurrency = (value: number) => `${value > 0 ? '+' : value < 0 ? '-' : ''}${formatCurrency(Math.abs(value))}`;

const toDateInputValue = (value?: string) => (value ? value.slice(0, 10) : '');

const toIsoDateTime = (value?: string) => {
  const trimmedValue = value?.trim();

  if (!trimmedValue) {
    return undefined;
  }

  return new Date(`${trimmedValue}T00:00:00.000Z`).toISOString();
};

const formatDateLabel = (value?: string) =>
  value
    ? new Intl.DateTimeFormat('ro-RO', {
        dateStyle: 'medium',
      }).format(new Date(value))
    : 'Nesetat';

const buildStripeReturnUrl = () =>
  typeof window === 'undefined' ? '/super-admin/saas' : `${window.location.origin}${window.location.pathname}`;

const describeExecutionPath = (executionPath: 'MANUAL' | 'STRIPE_UPDATE' | 'STRIPE_CHECKOUT') => {
  if (executionPath === 'STRIPE_UPDATE') {
    return 'Update direct pe subscription-ul Stripe existent';
  }

  if (executionPath === 'STRIPE_CHECKOUT') {
    return 'Checkout Stripe nou pentru reactivare sau relansare';
  }

  return 'Actualizare locală, fără modificare directă în Stripe';
};

type CommercialProfileFormValues = {
  plan: SuperAdminCommercialUpdateInput['plan'];
  isActive: boolean;
  billingEmail: string;
  stripeProrationBehavior: NonNullable<SuperAdminCommercialUpdateInput['stripeProrationBehavior']>;
  brandingDisplayName: string;
  brandingMark: string;
  brandingSupportEmail: string;
  brandingPrimaryColor: string;
  brandingAccentColor: string;
  brandingPublicHost: string;
  subscriptionStatus: SuperAdminCommercialUpdateInput['subscription']['status'];
  billingCycle: SuperAdminCommercialUpdateInput['subscription']['billingCycle'];
  seatCount: number;
  autoRenew: boolean;
  renewsAt: string;
  trialEndsAt: string;
  multiTenant: boolean;
  clientApp: boolean;
  smartbill: boolean;
  corporateBilling: boolean;
  reports: boolean;
  promoCodes: boolean;
  selfServiceSignup: boolean;
};

const emptyFormValues: CommercialProfileFormValues = {
  plan: 'PRO',
  isActive: true,
  billingEmail: '',
  stripeProrationBehavior: 'create_prorations',
  brandingDisplayName: '',
  brandingMark: '',
  brandingSupportEmail: '',
  brandingPrimaryColor: '#0f766e',
  brandingAccentColor: '#f59e0b',
  brandingPublicHost: '',
  subscriptionStatus: 'TRIAL',
  billingCycle: 'MONTHLY',
  seatCount: 1,
  autoRenew: true,
  renewsAt: '',
  trialEndsAt: '',
  multiTenant: true,
  clientApp: true,
  smartbill: false,
  corporateBilling: true,
  reports: true,
  promoCodes: true,
  selfServiceSignup: true,
};

export const SaasOverviewPage = () => {
  const pageMeta = getAppPageRouteMetaById('saasOverview');
  const queryClient = useQueryClient();
  const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<CommercialProfileFormValues>(emptyFormValues);
  const [billingFeedback, setBillingFeedback] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null);
  const subscriptionPreviewPayload: SuperAdminSubscriptionPreviewInput = {
    plan: formValues.plan,
    billingCycle: formValues.billingCycle,
    seatCount: Number(formValues.seatCount),
    autoRenew: formValues.autoRenew,
    stripeProrationBehavior: formValues.stripeProrationBehavior,
  };
  const overviewQuery = useQuery({
    queryKey: queryKeys.superAdmin.commercialOverview(),
    queryFn: () => apiService.getSuperAdminCommercialOverview(),
  });
  const commercialProfileQuery = useQuery({
    queryKey: selectedOrganizationId ? queryKeys.superAdmin.commercialProfile(selectedOrganizationId) : queryKeys.superAdmin.all,
    queryFn: () => apiService.getSuperAdminCommercialProfile(selectedOrganizationId!),
    enabled: Boolean(selectedOrganizationId),
  });
  const subscriptionPreviewQuery = useQuery({
    queryKey: selectedOrganizationId
      ? queryKeys.superAdmin.subscriptionPreview(selectedOrganizationId, subscriptionPreviewPayload)
      : [...queryKeys.superAdmin.all, 'subscription-preview', 'idle'],
    queryFn: () => apiService.previewSuperAdminSubscriptionChange(selectedOrganizationId!, subscriptionPreviewPayload),
    enabled: Boolean(selectedOrganizationId && commercialProfileQuery.data),
  });
  const updateProfileMutation = useMutation({
    mutationFn: (payload: SuperAdminCommercialUpdateInput) =>
      apiService.updateSuperAdminCommercialProfile(selectedOrganizationId!, payload),
    onSuccess: (profile) => {
      if (!selectedOrganizationId) {
        return;
      }

      queryClient.setQueryData(queryKeys.superAdmin.commercialProfile(selectedOrganizationId), profile);
      void queryClient.invalidateQueries({ queryKey: queryKeys.superAdmin.commercialOverview() });
      setSelectedOrganizationId(null);
    },
  });
  const syncSubscriptionMutation = useMutation({
    mutationFn: ({ organizationId, payload }: { organizationId: string; payload?: SuperAdminSubscriptionSyncInput }) =>
      apiService.syncSuperAdminSubscription(organizationId, payload),
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.superAdmin.commercialProfile(profile.organization.id), profile);
      void queryClient.invalidateQueries({ queryKey: queryKeys.superAdmin.commercialOverview() });
    },
  });
  const checkoutSessionMutation = useMutation({
    mutationFn: ({ organizationId, returnUrl }: { organizationId: string; returnUrl: string }) =>
      apiService.createSuperAdminSubscriptionCheckoutSession(organizationId, returnUrl),
  });
  const billingPortalMutation = useMutation({
    mutationFn: ({ organizationId, returnUrl }: { organizationId: string; returnUrl: string }) =>
      apiService.createSuperAdminSubscriptionBillingPortalSession(organizationId, returnUrl),
  });

  useDocumentTitle(buildDocumentTitle(pageMeta.title));

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const url = new URL(window.location.href);
    const organizationId = url.searchParams.get('organizationId');
    const checkoutState = url.searchParams.get('saasStripeCheckout');
    const portalState = url.searchParams.get('saasStripePortal');
    const checkoutSessionId = url.searchParams.get('session_id');

    if (!organizationId || (!checkoutState && !portalState)) {
      return;
    }

    const clearStripeParams = () => {
      url.searchParams.delete('organizationId');
      url.searchParams.delete('saasStripeCheckout');
      url.searchParams.delete('saasStripePortal');
      url.searchParams.delete('session_id');
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    };

    setSelectedOrganizationId(organizationId);

    if (checkoutState === 'cancelled') {
      setBillingFeedback({
        tone: 'info',
        text: 'Checkout-ul Stripe a fost anulat înainte de confirmarea abonamentului.',
      });
      clearStripeParams();
      return;
    }

    const payload =
      checkoutState === 'success' && checkoutSessionId ? { checkoutSessionId } satisfies SuperAdminSubscriptionSyncInput : {};
    const successMessage =
      checkoutState === 'success'
        ? 'Abonamentul Stripe a fost sincronizat după revenirea din checkout.'
        : 'Abonamentul Stripe a fost sincronizat după revenirea din Billing Portal.';

    void apiService
      .syncSuperAdminSubscription(organizationId, payload)
      .then((profile) => {
        queryClient.setQueryData(queryKeys.superAdmin.commercialProfile(profile.organization.id), profile);
        void queryClient.invalidateQueries({ queryKey: queryKeys.superAdmin.commercialOverview() });
        setBillingFeedback({
          tone: 'success',
          text: successMessage,
        });
      })
      .catch(() => {
        setBillingFeedback({
          tone: 'error',
          text: 'Nu am putut sincroniza automat starea abonamentului Stripe după redirect.',
        });
      })
      .finally(clearStripeParams);
  }, [queryClient]);

  useEffect(() => {
    const profile = commercialProfileQuery.data;

    if (!profile) {
      return;
    }

    setFormValues({
      plan: profile.organization.plan,
      isActive: profile.organization.isActive,
      billingEmail: profile.organization.billingEmail ?? '',
      stripeProrationBehavior: 'create_prorations',
      brandingDisplayName: profile.branding.displayName,
      brandingMark: profile.branding.mark ?? '',
      brandingSupportEmail: profile.branding.supportEmail ?? '',
      brandingPrimaryColor: profile.branding.primaryColor ?? '#0f766e',
      brandingAccentColor: profile.branding.accentColor ?? '#f59e0b',
      brandingPublicHost: profile.branding.publicHost ?? '',
      subscriptionStatus: profile.subscription.status,
      billingCycle: profile.subscription.billingCycle,
      seatCount: profile.subscription.seatCount,
      autoRenew: profile.subscription.autoRenew,
      renewsAt: toDateInputValue(profile.subscription.renewsAt),
      trialEndsAt: toDateInputValue(profile.subscription.trialEndsAt),
      multiTenant: profile.featureFlags.multiTenant,
      clientApp: profile.featureFlags.clientApp,
      smartbill: profile.featureFlags.smartbill,
      corporateBilling: profile.featureFlags.corporateBilling,
      reports: profile.featureFlags.reports,
      promoCodes: profile.featureFlags.promoCodes,
      selfServiceSignup: profile.featureFlags.selfServiceSignup,
    });
  }, [commercialProfileQuery.data]);

  useEffect(() => {
    if (selectedOrganizationId) {
      setBillingFeedback(null);
    }
  }, [selectedOrganizationId]);

  const handleFieldChange = <T extends keyof CommercialProfileFormValues>(field: T, value: CommercialProfileFormValues[T]) => {
    setFormValues((currentValues) => ({
      ...currentValues,
      [field]: value,
    }));
  };

  const handleSave = async () => {
    if (!selectedOrganizationId) {
      return;
    }

    await updateProfileMutation.mutateAsync({
      plan: formValues.plan,
      isActive: formValues.isActive,
      billingEmail: formValues.billingEmail || undefined,
      stripeProrationBehavior: formValues.stripeProrationBehavior,
      branding: {
        displayName: formValues.brandingDisplayName,
        mark: formValues.brandingMark || undefined,
        supportEmail: formValues.brandingSupportEmail || undefined,
        primaryColor: formValues.brandingPrimaryColor || undefined,
        accentColor: formValues.brandingAccentColor || undefined,
        publicHost: formValues.brandingPublicHost || undefined,
      },
      featureFlags: {
        multiTenant: formValues.multiTenant,
        clientApp: formValues.clientApp,
        smartbill: formValues.smartbill,
        corporateBilling: formValues.corporateBilling,
        reports: formValues.reports,
        promoCodes: formValues.promoCodes,
        selfServiceSignup: formValues.selfServiceSignup,
      },
      subscription: {
        status: formValues.subscriptionStatus,
        billingCycle: formValues.billingCycle,
        seatCount: Number(formValues.seatCount),
        autoRenew: formValues.autoRenew,
        renewsAt: toIsoDateTime(formValues.renewsAt),
        trialEndsAt: toIsoDateTime(formValues.trialEndsAt),
      },
    });
  };

  const handleStripeCheckout = async () => {
    if (!selectedOrganizationId) {
      return;
    }

    try {
      setBillingFeedback(null);
      const session = await checkoutSessionMutation.mutateAsync({
        organizationId: selectedOrganizationId,
        returnUrl: buildStripeReturnUrl(),
      });
      window.location.assign(session.url);
    } catch {
      setBillingFeedback({
        tone: 'error',
        text: 'Nu am putut porni checkout-ul Stripe pentru abonamentul organizației.',
      });
    }
  };

  const handleStripeBillingPortal = async () => {
    if (!selectedOrganizationId) {
      return;
    }

    try {
      setBillingFeedback(null);
      const session = await billingPortalMutation.mutateAsync({
        organizationId: selectedOrganizationId,
        returnUrl: buildStripeReturnUrl(),
      });
      window.location.assign(session.url);
    } catch {
      setBillingFeedback({
        tone: 'error',
        text: 'Nu am putut deschide Billing Portal pentru organizația selectată.',
      });
    }
  };

  const handleStripeSync = async () => {
    if (!selectedOrganizationId) {
      return;
    }

    try {
      setBillingFeedback(null);
      await syncSubscriptionMutation.mutateAsync({
        organizationId: selectedOrganizationId,
      });
      setBillingFeedback({
        tone: 'success',
        text: 'Starea abonamentului Stripe a fost sincronizată.',
      });
    } catch {
      setBillingFeedback({
        tone: 'error',
        text: 'Nu am putut sincroniza starea abonamentului Stripe.',
      });
    }
  };

  return (
    <PageHeader title={pageMeta.title} description={pageMeta.description}>
      <AppPageDataState isPending={overviewQuery.isPending} isError={overviewQuery.isError} error={overviewQuery.error}>
        {overviewQuery.data ? (
          <div className="stack">
            <div className="panel-grid-3">
              <Card className="metric-card" title="Organizații">
                <div className="stat-card-value">{overviewQuery.data.summary.organizationCount}</div>
                <div className="muted">{overviewQuery.data.summary.activeOrganizationCount} active</div>
              </Card>
              <Card className="metric-card" title="MRR">
                <div className="stat-card-value">{formatCurrency(overviewQuery.data.summary.monthlyRecurringRevenue)}</div>
                <div className="muted">{overviewQuery.data.summary.paidOrganizations} organizații plătitoare</div>
              </Card>
              <Card className="metric-card" title="ARR">
                <div className="stat-card-value">{formatCurrency(overviewQuery.data.summary.annualRunRate)}</div>
                <div className="muted">{overviewQuery.data.summary.trialOrganizations} în trial</div>
              </Card>
            </div>

            <div className="content-grid">
              <Card title="Distribuție pe planuri" description="Impactul MRR pe fiecare nivel comercial.">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Plan</th>
                      <th>Organizații</th>
                      <th>MRR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overviewQuery.data.planDistribution.map((entry) => (
                      <tr key={entry.plan}>
                        <td>{entry.plan}</td>
                        <td>{entry.organizations}</td>
                        <td>{formatCurrency(entry.monthlyRecurringRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              <Card title="Semnal comercial" description="Tenantii cu feature-uri și venit activ.">
                <div className="stack detail-list">
                  <div><strong>Active:</strong> {overviewQuery.data.summary.activeOrganizationCount}</div>
                  <div><strong>Trial:</strong> {overviewQuery.data.summary.trialOrganizations}</div>
                  <div><strong>Paid:</strong> {overviewQuery.data.summary.paidOrganizations}</div>
                  <div>
                    <strong>MRR mediu / tenant:</strong>{' '}
                    {formatCurrency(
                      overviewQuery.data.summary.organizationCount > 0
                        ? overviewQuery.data.summary.monthlyRecurringRevenue / overviewQuery.data.summary.organizationCount
                        : 0
                    )}
                  </div>
                </div>
              </Card>
            </div>

            <Card title="Organizații" description="Listă comercială pentru super-admin.">
              <div className="table-card-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Organizație</th>
                      <th>Plan</th>
                      <th>Subscription</th>
                      <th>Seats</th>
                      <th>Flags</th>
                      <th>MRR</th>
                      <th>Revenue 30d</th>
                      <th>Acțiuni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overviewQuery.data.organizations.map((organization) => (
                      <tr key={organization.organizationId}>
                        <td>
                          <strong>{organization.organizationName}</strong>
                          <div className="muted">{organization.organizationSlug}</div>
                        </td>
                        <td>{organization.plan}</td>
                        <td>{organization.subscriptionStatus}</td>
                        <td>{organization.seatCount}</td>
                        <td>{organization.featureFlagsEnabled}</td>
                        <td>{formatCurrency(organization.monthlyRecurringRevenue)}</td>
                        <td>{formatCurrency(organization.revenueLast30Days)}</td>
                        <td>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setSelectedOrganizationId(organization.organizationId)}
                          >
                            Gestionează
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        ) : null}
      </AppPageDataState>

      <Modal
        title="Profil comercial organizație"
        open={Boolean(selectedOrganizationId)}
        onClose={() => {
          setSelectedOrganizationId(null);
          updateProfileMutation.reset();
        }}
      >
        {commercialProfileQuery.isPending ? (
          <div className="empty-state">Se încarcă profilul comercial...</div>
        ) : commercialProfileQuery.isError ? (
          <div className="field-error">Nu am putut încărca profilul comercial al organizației.</div>
        ) : (
          <div className="stack">
            {commercialProfileQuery.data ? (
              <Card
                title="Stripe Billing"
                description="Checkout-ul și portalul Stripe folosesc valorile deja salvate pentru plan, seats și ciclu de facturare."
              >
                <div className="stack detail-list">
                  <div><strong>Provider:</strong> {commercialProfileQuery.data.subscription.provider}</div>
                  <div>
                    <strong>Gestionat prin Stripe:</strong>{' '}
                    {commercialProfileQuery.data.subscription.managedByStripe ? 'Da' : 'Nu încă'}
                  </div>
                  <div><strong>Stripe customer:</strong> {commercialProfileQuery.data.subscription.stripeCustomerId ?? 'Nesetat'}</div>
                  <div>
                    <strong>Stripe subscription:</strong>{' '}
                    {commercialProfileQuery.data.subscription.stripeSubscriptionId ?? 'Nesetat'}
                  </div>
                  <div>
                    <strong>Perioadă curentă până la:</strong>{' '}
                    {formatDateLabel(commercialProfileQuery.data.subscription.stripeCurrentPeriodEnd)}
                  </div>
                </div>
                <div className="panel-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleStripeCheckout()}
                    disabled={checkoutSessionMutation.isPending}
                  >
                    {checkoutSessionMutation.isPending ? 'Se pregătește...' : 'Stripe Checkout'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleStripeBillingPortal()}
                    disabled={
                      billingPortalMutation.isPending || !commercialProfileQuery.data.subscription.stripeCustomerId
                    }
                  >
                    {billingPortalMutation.isPending ? 'Se deschide...' : 'Billing Portal'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void handleStripeSync()}
                    disabled={syncSubscriptionMutation.isPending}
                  >
                    {syncSubscriptionMutation.isPending ? 'Se sincronizează...' : 'Sync Stripe'}
                  </Button>
                </div>
                {billingFeedback ? (
                  <div className={billingFeedback.tone === 'error' ? 'field-error' : 'muted'}>{billingFeedback.text}</div>
                ) : null}
              </Card>
            ) : null}

            {subscriptionPreviewQuery.data ? (
              <Card
                title="Preview Comercial"
                description="Impactul estimat înainte de salvare pentru plan, seats, MRR și compatibilitatea cu catalogul Stripe."
              >
                <div className="stack detail-list">
                  <div><strong>Flux aplicat:</strong> {describeExecutionPath(subscriptionPreviewQuery.data.executionPath)}</div>
                  <div>
                    <strong>MRR:</strong>{' '}
                    {formatCurrency(subscriptionPreviewQuery.data.currentMonthlyRecurringRevenue)} {'->'}{' '}
                    {formatCurrency(subscriptionPreviewQuery.data.nextMonthlyRecurringRevenue)}
                  </div>
                  <div>
                    <strong>Delta MRR:</strong> {formatSignedCurrency(subscriptionPreviewQuery.data.monthlyRecurringRevenueDelta)}
                  </div>
                  <div>
                    <strong>Delta ARR:</strong> {formatSignedCurrency(subscriptionPreviewQuery.data.annualRunRateDelta)}
                  </div>
                  <div>
                    <strong>Seats:</strong> {subscriptionPreviewQuery.data.currentSeatCount} {'->'} {subscriptionPreviewQuery.data.nextSeatCount}
                  </div>
                  <div><strong>Proration:</strong> {subscriptionPreviewQuery.data.prorationLabel}</div>
                </div>
                <div className={subscriptionPreviewQuery.data.desiredCatalogSupported ? 'muted' : 'field-error'}>
                  {subscriptionPreviewQuery.data.desiredCatalogSupported
                    ? 'Combinația selectată este acoperită de catalogul Stripe.'
                    : 'Combinația selectată nu există în catalogul Stripe.'}
                </div>
                {subscriptionPreviewQuery.data.requiresCatalogForManagedUpdate &&
                !subscriptionPreviewQuery.data.canApplyManagedUpdate ? (
                  <div className="field-error">
                    Tenantul este gestionat prin Stripe, iar update-ul nu poate fi aplicat până nu configurezi price ids pentru
                    combinația selectată.
                  </div>
                ) : null}
                <div className="stack detail-list">
                  {subscriptionPreviewQuery.data.catalogCoverage.map((entry) => (
                    <div key={`${entry.plan}-${entry.billingCycle}`}>
                      <strong>{entry.plan} / {entry.billingCycle}:</strong>{' '}
                      {entry.supported ? 'catalog Stripe configurat' : 'neconfigurat'}
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            <div className="form-grid">
              <div className="field">
                <label htmlFor="saas-plan">Plan</label>
                <Select id="saas-plan" value={formValues.plan} onChange={(event) => handleFieldChange('plan', event.target.value as CommercialProfileFormValues['plan'])}>
                  <option value="BASIC">Basic</option>
                  <option value="PRO">Pro</option>
                  <option value="ENTERPRISE">Enterprise</option>
                </Select>
              </div>
              <div className="field">
                <label htmlFor="saas-status">Subscription status</label>
                <Select
                  id="saas-status"
                  value={formValues.subscriptionStatus}
                  onChange={(event) =>
                    handleFieldChange('subscriptionStatus', event.target.value as CommercialProfileFormValues['subscriptionStatus'])
                  }
                >
                  <option value="TRIAL">Trial</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PAST_DUE">Past due</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
              </div>
              <div className="field">
                <label htmlFor="saas-billing-email">Email billing</label>
                <Input
                  id="saas-billing-email"
                  value={formValues.billingEmail}
                  onChange={(event) => handleFieldChange('billingEmail', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-proration-behavior">Stripe proration</label>
                <Select
                  id="saas-proration-behavior"
                  value={formValues.stripeProrationBehavior}
                  onChange={(event) =>
                    handleFieldChange(
                      'stripeProrationBehavior',
                      event.target.value as CommercialProfileFormValues['stripeProrationBehavior']
                    )
                  }
                >
                  <option value="create_prorations">Create prorations</option>
                  <option value="always_invoice">Always invoice</option>
                  <option value="none">No proration</option>
                </Select>
              </div>
              <div className="field">
                <label htmlFor="saas-seat-count">Seat count</label>
                <Input
                  id="saas-seat-count"
                  type="number"
                  min={1}
                  value={formValues.seatCount}
                  onChange={(event) => handleFieldChange('seatCount', Number(event.target.value))}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-billing-cycle">Billing cycle</label>
                <Select
                  id="saas-billing-cycle"
                  value={formValues.billingCycle}
                  onChange={(event) =>
                    handleFieldChange('billingCycle', event.target.value as CommercialProfileFormValues['billingCycle'])
                  }
                >
                  <option value="MONTHLY">Monthly</option>
                  <option value="ANNUAL">Annual</option>
                </Select>
              </div>
              <div className="field">
                <label htmlFor="saas-renews-at">Renews at</label>
                <Input
                  id="saas-renews-at"
                  type="date"
                  value={formValues.renewsAt}
                  onChange={(event) => handleFieldChange('renewsAt', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-trial-ends">Trial ends</label>
                <Input
                  id="saas-trial-ends"
                  type="date"
                  value={formValues.trialEndsAt}
                  onChange={(event) => handleFieldChange('trialEndsAt', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-display-name">Display name</label>
                <Input
                  id="saas-display-name"
                  value={formValues.brandingDisplayName}
                  onChange={(event) => handleFieldChange('brandingDisplayName', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-mark">Mark</label>
                <Input
                  id="saas-mark"
                  value={formValues.brandingMark}
                  onChange={(event) => handleFieldChange('brandingMark', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-primary-color">Primary color</label>
                <Input
                  id="saas-primary-color"
                  value={formValues.brandingPrimaryColor}
                  onChange={(event) => handleFieldChange('brandingPrimaryColor', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-accent-color">Accent color</label>
                <Input
                  id="saas-accent-color"
                  value={formValues.brandingAccentColor}
                  onChange={(event) => handleFieldChange('brandingAccentColor', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-support-email">Support email</label>
                <Input
                  id="saas-support-email"
                  value={formValues.brandingSupportEmail}
                  onChange={(event) => handleFieldChange('brandingSupportEmail', event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="saas-public-host">Public host</label>
                <Input
                  id="saas-public-host"
                  value={formValues.brandingPublicHost}
                  onChange={(event) => handleFieldChange('brandingPublicHost', event.target.value)}
                />
              </div>
            </div>

            <div className="checkbox-grid">
              {[
                ['isActive', 'Tenant activ'],
                ['autoRenew', 'Auto renew'],
                ['multiTenant', 'Multi-tenant'],
                ['clientApp', 'Client app'],
                ['smartbill', 'SmartBill'],
                ['corporateBilling', 'Corporate billing'],
                ['reports', 'Reports'],
                ['promoCodes', 'Promo codes'],
                ['selfServiceSignup', 'Self-service signup'],
              ].map(([field, label]) => (
                <label key={field} className="checkbox-chip">
                  <input
                    type="checkbox"
                    checked={Boolean(formValues[field as keyof CommercialProfileFormValues])}
                    onChange={(event) =>
                      handleFieldChange(
                        field as keyof CommercialProfileFormValues,
                        event.target.checked as CommercialProfileFormValues[keyof CommercialProfileFormValues]
                      )
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {updateProfileMutation.isError ? (
              <div className="field-error">Nu am putut salva profilul comercial al organizației.</div>
            ) : null}

            <div className="panel-actions">
              <Button type="button" variant="ghost" onClick={() => setSelectedOrganizationId(null)}>
                Anulează
              </Button>
              <Button type="button" onClick={() => void handleSave()} disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? 'Se salvează...' : 'Salvează profilul'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PageHeader>
  );
};

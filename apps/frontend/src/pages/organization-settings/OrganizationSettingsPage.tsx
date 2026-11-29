import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { getAppPageRouteMetaById } from '@/app/router/routeMeta';
import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { PageHeader } from '@/app/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import { buildDocumentTitle } from '@/app/router/routeMeta';
import { tenantSettingsUpdateSchema, type TenantSettingsUpdateSchema } from '@/utils/validators';
import { labelFor, subscriptionStatusLabel } from '@/utils/labels';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: 0,
  }).format(value);

export const OrganizationSettingsPage = () => {
  const pageMeta = getAppPageRouteMetaById('organizationSettings');
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: queryKeys.tenant.settings(),
    queryFn: () => apiService.getCurrentTenantSettings(),
  });
  const form = useForm<TenantSettingsUpdateSchema>({
    resolver: zodResolver(tenantSettingsUpdateSchema),
    defaultValues: {
      branding: {
        displayName: '',
        mark: '',
        primaryColor: '#0f766e',
        accentColor: '#f59e0b',
        supportEmail: '',
        publicHost: '',
      },
      featureFlags: {
        multiTenant: true,
        clientApp: true,
        smartbill: false,
        corporateBilling: true,
        reports: true,
        promoCodes: true,
        selfServiceSignup: true,
      },
      billingEmail: '',
      subscription: {
        billingCycle: 'MONTHLY',
        autoRenew: true,
      },
    },
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = form;
  const saveMutation = useMutation({
    mutationFn: (payload: TenantSettingsUpdateSchema) => apiService.updateCurrentTenantSettings(payload),
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.tenant.settings(), settings);
      queryClient.setQueryData(queryKeys.tenant.branding(), settings.branding);
      reset({
        branding: settings.branding,
        featureFlags: settings.featureFlags,
        billingEmail: settings.organization.billingEmail ?? '',
        subscription: {
          billingCycle: settings.subscription.billingCycle,
          autoRenew: settings.subscription.autoRenew,
        },
      });
    },
  });

  useDocumentTitle(buildDocumentTitle(pageMeta.title));

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }

    reset({
      branding: settingsQuery.data.branding,
      featureFlags: settingsQuery.data.featureFlags,
      billingEmail: settingsQuery.data.organization.billingEmail ?? '',
      subscription: {
        billingCycle: settingsQuery.data.subscription.billingCycle,
        autoRenew: settingsQuery.data.subscription.autoRenew,
      },
    });
  }, [reset, settingsQuery.data]);

  const settings = settingsQuery.data;

  return (
    <PageHeader title={pageMeta.title} description={pageMeta.description}>
      <AppPageDataState isPending={settingsQuery.isPending} isError={settingsQuery.isError} error={settingsQuery.error}>
        {settings ? (
          <form className="stack" onSubmit={handleSubmit(async (values) => saveMutation.mutateAsync(values))}>
            <div className="content-grid">
              <div className="stack">
                <Card title="Branding tenant" description="Numele, monograma și culorile principale ale organizației.">
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="displayName">Display name</label>
                      <Input id="displayName" {...register('branding.displayName')} />
                      {errors.branding?.displayName ? <span className="field-error">{errors.branding.displayName.message}</span> : null}
                    </div>
                    <div className="field">
                      <label htmlFor="mark">Monogramă</label>
                      <Input id="mark" {...register('branding.mark')} />
                      {errors.branding?.mark ? <span className="field-error">{errors.branding.mark.message}</span> : null}
                    </div>
                    <div className="field">
                      <label htmlFor="primaryColor">Culoare principală</label>
                      <Input id="primaryColor" {...register('branding.primaryColor')} />
                      {errors.branding?.primaryColor ? <span className="field-error">{errors.branding.primaryColor.message}</span> : null}
                    </div>
                    <div className="field">
                      <label htmlFor="accentColor">Culoare accent</label>
                      <Input id="accentColor" {...register('branding.accentColor')} />
                      {errors.branding?.accentColor ? <span className="field-error">{errors.branding.accentColor.message}</span> : null}
                    </div>
                    <div className="field">
                      <label htmlFor="supportEmail">Email suport</label>
                      <Input id="supportEmail" {...register('branding.supportEmail')} />
                      {errors.branding?.supportEmail ? <span className="field-error">{errors.branding.supportEmail.message}</span> : null}
                    </div>
                    <div className="field">
                      <label htmlFor="publicHost">Host public</label>
                      <Input id="publicHost" {...register('branding.publicHost')} />
                      {errors.branding?.publicHost ? <span className="field-error">{errors.branding.publicHost.message}</span> : null}
                    </div>
                  </div>
                </Card>

                <Card title="Feature Flags" description="Activează sau dezactivează modulele comerciale per organizație.">
                  <div className="checkbox-grid">
                    {[
                      ['featureFlags.multiTenant', 'Multi-tenant'],
                      ['featureFlags.clientApp', 'Client app'],
                      ['featureFlags.smartbill', 'SmartBill'],
                      ['featureFlags.corporateBilling', 'Corporate billing'],
                      ['featureFlags.reports', 'Reports'],
                      ['featureFlags.promoCodes', 'Promo codes'],
                      ['featureFlags.selfServiceSignup', 'Self-service signup'],
                    ].map(([fieldName, label]) => (
                      <label key={fieldName} className="checkbox-chip">
                        <input type="checkbox" {...register(fieldName as keyof TenantSettingsUpdateSchema)} />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </Card>

                <Card
                  title="Facturare SaaS"
                  description="Datele comerciale expuse tenantului și preferințele de reînnoire."
                  actions={
                    <Button type="submit" disabled={saveMutation.isPending}>
                      {saveMutation.isPending ? 'Se salvează...' : 'Salvează setările'}
                    </Button>
                  }
                >
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="billingEmail">Email billing</label>
                      <Input id="billingEmail" {...register('billingEmail')} />
                      {errors.billingEmail ? <span className="field-error">{errors.billingEmail.message}</span> : null}
                    </div>
                    <div className="field">
                      <label htmlFor="billingCycle">Ciclu facturare</label>
                      <Select id="billingCycle" {...register('subscription.billingCycle')}>
                        <option value="MONTHLY">Monthly</option>
                        <option value="ANNUAL">Annual</option>
                      </Select>
                    </div>
                    <label className="checkbox-chip organization-settings-checkbox form-grid-full">
                      <input type="checkbox" {...register('subscription.autoRenew')} />
                      <span>Reînnoire automată</span>
                    </label>
                  </div>
                  {saveMutation.isError ? (
                    <div className="field-error">Nu am putut salva setările organizației.</div>
                  ) : null}
                </Card>
              </div>

              <div className="stack">
                <Card title="Profil organizație" description="Identitatea tenantului curent și starea abonamentului.">
                  <div className="stack detail-list">
                    <div><strong>Nume:</strong> {settings.organization.name}</div>
                    <div><strong>Slug:</strong> {settings.organization.slug}</div>
                    <div><strong>Plan:</strong> {settings.organization.plan}</div>
                    <div><strong>Status abonament:</strong> {labelFor(subscriptionStatusLabel, settings.subscription.status)}</div>
                    <div><strong>Billing:</strong> {settings.organization.billingEmail ?? 'Nesetat'}</div>
                  </div>
                </Card>

                <Card title="Sumar comercial" description="Estimarea lunară și impactul abonamentului curent.">
                  <div className="panel-grid-2">
                    <div className="metric-card">
                      <div className="stat-card-label">MRR estimat</div>
                      <div className="stat-card-value">{formatCurrency(settings.subscription.estimatedMonthlyTotal)}</div>
                    </div>
                    <div className="metric-card">
                      <div className="stat-card-label">ARR estimat</div>
                      <div className="stat-card-value">{formatCurrency(settings.subscription.estimatedAnnualRunRate)}</div>
                    </div>
                    <div className="metric-card">
                      <div className="stat-card-label">Seat-uri</div>
                      <div className="stat-card-value">{settings.subscription.seatCount}</div>
                    </div>
                    <div className="metric-card">
                      <div className="stat-card-label">Renews at</div>
                      <div className="stat-card-value stat-card-value-compact">
                        {settings.subscription.renewsAt ? new Date(settings.subscription.renewsAt).toLocaleDateString('ro-RO') : 'n/a'}
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          </form>
        ) : null}
      </AppPageDataState>
    </PageHeader>
  );
};

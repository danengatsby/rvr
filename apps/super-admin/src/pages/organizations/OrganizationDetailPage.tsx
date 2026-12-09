import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlanType } from '@taxi/shared';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/app/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { apiService } from '@/services/api';

export const OrganizationDetailPage = () => {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    slug: '',
    timezone: 'Europe/Bucharest',
    plan: 'PRO' as PlanType,
    billingEmail: '',
  });
  const [message, setMessage] = useState('');

  const organizationQuery = useQuery({
    queryKey: ['organization', id],
    queryFn: () => apiService.getOrganization(id),
    enabled: id.length > 0,
  });

  const statsQuery = useQuery({
    queryKey: ['organization-stats', id],
    queryFn: () => apiService.getOrganizationStats(id),
    enabled: id.length > 0,
  });

  useEffect(() => {
    if (!organizationQuery.data) {
      return;
    }

    setForm({
      name: organizationQuery.data.name,
      slug: organizationQuery.data.slug,
      timezone: organizationQuery.data.timezone,
      plan: organizationQuery.data.plan,
      billingEmail: organizationQuery.data.billingEmail ?? '',
    });
  }, [organizationQuery.data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiService.updateOrganization(id, {
        name: form.name,
        slug: form.slug,
        timezone: form.timezone,
        plan: form.plan,
        billingEmail: form.billingEmail.trim() || undefined,
      }),
    onSuccess: async () => {
      setMessage('Organizația a fost actualizată.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['organization', id] }),
        queryClient.invalidateQueries({ queryKey: ['organizations'] }),
      ]);
    },
  });

  const errorMessage = updateMutation.error instanceof Error ? updateMutation.error.message : '';

  return (
    <PageHeader
      title={organizationQuery.data?.name ?? 'Detaliu organizație'}
      description="Configurare tenant, plan comercial și indicatori operaționali cross-tenant."
    >
      {organizationQuery.isPending ? (
        <div className="empty-state">Se încarcă organizația...</div>
      ) : organizationQuery.isError ? (
        <div className="field-error">
          {organizationQuery.error instanceof Error ? organizationQuery.error.message : 'Nu am putut încărca organizația.'}
        </div>
      ) : (
        <div className="content-grid">
          <Card title="Setări organizație" description="Editează datele globale ale tenantului.">
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                setMessage('');
                updateMutation.mutate();
              }}
            >
              <div className="field">
                <label htmlFor="org-detail-name">Nume</label>
                <Input
                  id="org-detail-name"
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="org-detail-slug">Slug</label>
                <Input
                  id="org-detail-slug"
                  value={form.slug}
                  onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value.toLowerCase() }))}
                />
              </div>
              <div className="field">
                <label htmlFor="org-detail-timezone">Fus orar (IANA)</label>
                <Input
                  id="org-detail-timezone"
                  value={form.timezone}
                  onChange={(event) => setForm((current) => ({ ...current, timezone: event.target.value }))}
                  placeholder="Europe/Bucharest"
                />
              </div>
              <div className="field">
                <label htmlFor="org-detail-plan">Plan</label>
                <Select
                  id="org-detail-plan"
                  value={form.plan}
                  onChange={(event) => setForm((current) => ({ ...current, plan: event.target.value as PlanType }))}
                >
                  <option value="BASIC">BASIC</option>
                  <option value="PRO">PRO</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </Select>
              </div>
              <div className="field">
                <label htmlFor="org-detail-billing-email">Billing email</label>
                <Input
                  id="org-detail-billing-email"
                  type="email"
                  value={form.billingEmail}
                  onChange={(event) => setForm((current) => ({ ...current, billingEmail: event.target.value }))}
                />
              </div>
              {errorMessage ? <div className="field-error">{errorMessage}</div> : null}
              {message ? <div className="success-text">{message}</div> : null}
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Se salvează...' : 'Salvează modificările'}
              </Button>
            </form>
          </Card>

          <Card title="Statistici tenant" description="Snapshot operațional agregat pe organizația selectată.">
            {statsQuery.isPending ? (
              <div className="empty-state">Se încarcă statisticile...</div>
            ) : statsQuery.isError ? (
              <div className="field-error">
                {statsQuery.error instanceof Error ? statsQuery.error.message : 'Nu am putut încărca statisticile.'}
              </div>
            ) : statsQuery.data ? (
              <div className="stats-grid">
                <div className="stat-card">
                  <span className="muted">Utilizatori</span>
                  <strong>{statsQuery.data.totalUsers}</strong>
                </div>
                <div className="stat-card">
                  <span className="muted">Șoferi</span>
                  <strong>{statsQuery.data.totalDrivers}</strong>
                </div>
                <div className="stat-card">
                  <span className="muted">Vehicule active</span>
                  <strong>{statsQuery.data.activeVehicles}</strong>
                </div>
                <div className="stat-card">
                  <span className="muted">Curse totale</span>
                  <strong>{statsQuery.data.totalRides}</strong>
                </div>
                <div className="stat-card">
                  <span className="muted">Venit total</span>
                  <strong>{statsQuery.data.revenueTotal.toFixed(2)} RON</strong>
                </div>
                <div className="stat-card">
                  <span className="muted">Venit 30 zile</span>
                  <strong>{statsQuery.data.revenueLast30Days.toFixed(2)} RON</strong>
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </PageHeader>
  );
};

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganizationSummary, PlanType } from '@taxi/shared';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/app/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { apiService } from '@/services/api';

const emptyForm = {
  name: '',
  slug: '',
  plan: 'PRO' as PlanType,
  billingEmail: '',
};

export const OrganizationsPage = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState('');

  const organizationsQuery = useQuery({
    queryKey: ['organizations'],
    queryFn: () => apiService.getOrganizations(),
  });

  const refreshOrganizations = () => queryClient.invalidateQueries({ queryKey: ['organizations'] });

  const createMutation = useMutation({
    mutationFn: () =>
      apiService.createOrganization({
        name: form.name,
        slug: form.slug,
        plan: form.plan,
        billingEmail: form.billingEmail.trim() || undefined,
      }),
    onSuccess: async (organization) => {
      setForm(emptyForm);
      setMessage(`Organizația ${organization.name} a fost creată.`);
      await refreshOrganizations();
    },
  });

  const suspendMutation = useMutation({
    mutationFn: (organizationId: string) => apiService.suspendOrganization(organizationId),
    onSuccess: async (organization) => {
      setMessage(`Organizația ${organization.name} a fost suspendată.`);
      await refreshOrganizations();
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (organizationId: string) => apiService.archiveOrganization(organizationId),
    onSuccess: async (organization) => {
      setMessage(`Organizația ${organization.name} a fost arhivată.`);
      await refreshOrganizations();
    },
  });

  const errorMessage =
    createMutation.error instanceof Error
      ? createMutation.error.message
      : suspendMutation.error instanceof Error
        ? suspendMutation.error.message
        : archiveMutation.error instanceof Error
          ? archiveMutation.error.message
          : '';

  return (
    <PageHeader
      title="Organizații"
      description="CRUD tenant, control plan și acces la detaliul fiecărei organizații."
      actions={
        <Button variant="secondary" onClick={() => void refreshOrganizations()}>
          Reîmprospătează
        </Button>
      }
    >
      <div className="content-grid">
        <Card title="Organizație nouă" description="Creează un tenant nou cu plan și billing email.">
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              setMessage('');
              createMutation.mutate();
            }}
          >
            <div className="field">
              <label htmlFor="org-name">Nume</label>
              <Input id="org-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
            </div>
            <div className="field">
              <label htmlFor="org-slug">Slug</label>
              <Input id="org-slug" value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value.toLowerCase() }))} />
            </div>
            <div className="field">
              <label htmlFor="org-plan">Plan</label>
              <Select
                id="org-plan"
                value={form.plan}
                onChange={(event) => setForm((current) => ({ ...current, plan: event.target.value as PlanType }))}
              >
                <option value="BASIC">BASIC</option>
                <option value="PRO">PRO</option>
                <option value="ENTERPRISE">ENTERPRISE</option>
              </Select>
            </div>
            <div className="field">
              <label htmlFor="org-billing-email">Billing email</label>
              <Input
                id="org-billing-email"
                type="email"
                value={form.billingEmail}
                onChange={(event) => setForm((current) => ({ ...current, billingEmail: event.target.value }))}
              />
            </div>
            {errorMessage ? <div className="field-error">{errorMessage}</div> : null}
            {message ? <div className="success-text">{message}</div> : null}
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Se creează...' : 'Creează organizația'}
            </Button>
          </form>
        </Card>

        <Card title="Tenant-uri existente" description="Listă globală, cu acțiuni de suspendare și arhivare.">
          {organizationsQuery.isPending ? (
            <div className="empty-state">Se încarcă organizațiile...</div>
          ) : organizationsQuery.isError ? (
            <div className="field-error">
              {organizationsQuery.error instanceof Error ? organizationsQuery.error.message : 'Nu am putut încărca organizațiile.'}
            </div>
          ) : (
            <div className="table-shell">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nume</th>
                    <th>Slug</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {(organizationsQuery.data ?? []).map((organization: OrganizationSummary) => (
                    <tr key={organization.id}>
                      <td>
                        <Link to={`/organizations/${organization.id}`} className="inline-link">
                          {organization.name}
                        </Link>
                      </td>
                      <td>{organization.slug}</td>
                      <td>{organization.plan}</td>
                      <td>
                        <span className={`status-chip ${organization.deletedAt ? 'status-chip-danger' : organization.isActive ? 'status-chip-success' : 'status-chip-warning'}`}>
                          {organization.deletedAt ? 'Arhivată' : organization.isActive ? 'Activă' : 'Suspendată'}
                        </span>
                      </td>
                      <td>
                        <div className="action-row">
                          <Button variant="ghost" onClick={() => suspendMutation.mutate(organization.id)} disabled={!organization.isActive || suspendMutation.isPending}>
                            Suspendă
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => archiveMutation.mutate(organization.id)}
                            disabled={Boolean(organization.deletedAt) || archiveMutation.isPending}
                          >
                            Arhivează
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </PageHeader>
  );
};

import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/app/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { apiService } from '@/services/api';

export const BillingPage = () => {
  const billingQuery = useQuery({
    queryKey: ['super-admin-billing'],
    queryFn: () => apiService.getBillingOverview(),
  });

  return (
    <PageHeader
      title="Billing overview"
      description="Venituri agregate și plăți finalizate/refundate pe fiecare organizație."
    >
      <Card>
        {billingQuery.isPending ? (
          <div className="empty-state">Se încarcă billing overview...</div>
        ) : billingQuery.isError ? (
          <div className="field-error">
            {billingQuery.error instanceof Error ? billingQuery.error.message : 'Nu am putut încărca billing overview.'}
          </div>
        ) : (
          <div className="table-shell">
            <table className="table">
              <thead>
                <tr>
                  <th>Organizație</th>
                  <th>Slug</th>
                  <th>Plăți finalizate</th>
                  <th>Venit total</th>
                  <th>Venit 30 zile</th>
                  <th>Refund-uri</th>
                </tr>
              </thead>
              <tbody>
                {(billingQuery.data ?? []).map((entry) => (
                  <tr key={entry.organizationId}>
                    <td>{entry.organizationName}</td>
                    <td>{entry.organizationSlug}</td>
                    <td>{entry.completedPayments}</td>
                    <td>{entry.revenueTotal.toFixed(2)} RON</td>
                    <td>{entry.revenueLast30Days.toFixed(2)} RON</td>
                    <td>{entry.refundedPayments}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PageHeader>
  );
};

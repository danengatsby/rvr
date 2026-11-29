import type { ClientRideRecord, InvoiceRecord } from '@taxi/shared';
import { formatDateTime, formatMoney, getRideStatusLabel } from '@/lib/format';

type RidesScreenProps = {
  rides: ClientRideRecord[];
  invoices: InvoiceRecord[];
  isLoading: boolean;
};

const invoiceStatusLabels: Record<InvoiceRecord['status'], string> = {
  DRAFT: 'În pregătire',
  ISSUED: 'Emisă',
  SENT: 'Trimisă',
  PAID: 'Plătită',
  OVERDUE: 'Scadentă',
  CANCELLED: 'Anulată',
};

export const RidesScreen = ({ rides, invoices, isLoading }: RidesScreenProps) => (
  <div className="stack">
    <section className="card">
      <h2>Cursele tale</h2>
      {isLoading ? (
        <p className="muted">Se încarcă...</p>
      ) : rides.length === 0 ? (
        <p className="muted">Nu ai încă nicio cursă.</p>
      ) : (
        <ul className="list">
          {rides.map((ride) => (
            <li key={ride.id} className="list-item">
              <div>
                <strong>{ride.dropoffAddress}</strong>
                <span className="muted">din {ride.pickupAddress}</span>
                <span className="muted">{formatDateTime(ride.completedAt ?? ride.cancelledAt ?? ride.createdAt)}</span>
              </div>
              <div className="list-meta">
                <strong>{formatMoney(ride.price)}</strong>
                <span className={ride.status === 'CANCELLED' ? 'tag tag-muted' : 'tag'}>{getRideStatusLabel(ride)}</span>
                {ride.ratingScore ? <span className="muted">{'★'.repeat(ride.ratingScore)}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>

    {invoices.length > 0 ? (
      <section className="card">
        <h2>Facturi</h2>
        <ul className="list">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="list-item">
              <div>
                <strong>{invoice.invoiceNumber}</strong>
                <span className="muted">{formatDateTime(invoice.issuedAt ?? invoice.createdAt)}</span>
              </div>
              <div className="list-meta">
                <strong>{formatMoney(invoice.total)}</strong>
                <span className="tag">{invoiceStatusLabels[invoice.status] ?? invoice.status}</span>
                {invoice.pdfUrl ? (
                  <a className="inline-link" href={invoice.pdfUrl} target="_blank" rel="noreferrer">
                    PDF
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    ) : null}
  </div>
);

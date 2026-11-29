import type { PaymentMethod, RideRecord } from '@taxi/shared';
import { buildGoogleMapsUrl, buildPhoneUrl, buildWazeUrl, getNavigationTarget } from '@/features/ride/rideLinks';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: 2,
  }).format(value);

type PaymentCopy = {
  label: string;
  instruction: string;
  collectsCash: boolean;
};

const getPaymentCopy = (paymentMethod: PaymentMethod | undefined, price: number): PaymentCopy => {
  switch (paymentMethod) {
    case 'CARD':
      return { label: 'Card', instruction: 'Clientul plătește cu cardul în aplicație. Nu încasezi bani.', collectsCash: false };
    case 'VOUCHER':
      return { label: 'Voucher', instruction: 'Clientul plătește cu voucher. Nu încasezi bani.', collectsCash: false };
    case 'CORPORATE_ACCOUNT':
      return { label: 'Cont firmă', instruction: 'Cursa se facturează firmei. Nu încasezi bani.', collectsCash: false };
    case 'CASH':
    default:
      return { label: 'Cash', instruction: `Încasezi ${formatCurrency(price)} de la client.`, collectsCash: true };
  }
};

type RideDetailsProps = {
  ride: RideRecord;
  /** Offers only need payment and notes; navigation and calling start once the ride is accepted. */
  showActions?: boolean;
};

export const RideDetails = ({ ride, showActions = true }: RideDetailsProps) => {
  const payment = getPaymentCopy(ride.paymentMethod, ride.price);
  const target = getNavigationTarget(ride);
  const notes = ride.notes?.trim();

  return (
    <div className="ride-details">
      <div className={`payment-callout ${payment.collectsCash ? 'payment-callout-cash' : ''}`.trim()}>
        <span className="payment-label">Plată: {payment.label}</span>
        <strong>{payment.instruction}</strong>
      </div>

      {notes ? (
        <div className="ride-notes">
          <span className="detail-label">Observații</span>
          <p>{notes}</p>
        </div>
      ) : null}

      <div className="client-line">
        <span className="detail-label">Client</span>
        <strong>{ride.clientName ?? 'Client fără nume'}</strong>
        {!ride.clientPhone && showActions ? (
          <span className="muted">Telefonul clientului lipsește. Cere-l dispecerului prin chat.</span>
        ) : null}
      </div>

      {showActions ? (
        <div className="action-links">
          <a className="link-button" href={buildGoogleMapsUrl(target)} target="_blank" rel="noreferrer">
            Google Maps
          </a>
          <a className="link-button" href={buildWazeUrl(target)} target="_blank" rel="noreferrer">
            Waze
          </a>
          {ride.clientPhone ? (
            <a className="link-button link-button-call" href={buildPhoneUrl(ride.clientPhone)}>
              Sună clientul
            </a>
          ) : null}
        </div>
      ) : null}
      {showActions ? <p className="muted action-hint">Navigarea te duce spre {target.label}.</p> : null}
    </div>
  );
};

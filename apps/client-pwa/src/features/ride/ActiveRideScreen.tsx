import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { ClientRideRecord } from '@taxi/shared';
import { TrackingMap } from '@/features/tracking/TrackingMap';
import { useRideTracking } from '@/features/ride/useRideTracking';
import {
  estimateMinutesAway,
  formatMoney,
  formatTime,
  getRideStatusLabel,
  hasDriverArrived,
  toTelUrl,
} from '@/lib/format';
import { apiService } from '@/services/api';

type ActiveRideScreenProps = {
  ride: ClientRideRecord;
  onChanged: () => void;
};

const paymentLabels: Record<string, string> = {
  CASH: 'Cash, la șofer',
  CARD: 'Card',
  VOUCHER: 'Voucher',
  CORPORATE_ACCOUNT: 'Cont firmă',
};

export const ActiveRideScreen = ({ ride, onChanged }: ActiveRideScreenProps) => {
  const { tracking } = useRideTracking(ride.id);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const cancelMutation = useMutation({
    mutationFn: () => apiService.cancelRide(ride.id),
    onSuccess: onChanged,
  });

  const current = tracking?.ride ?? ride;
  const driver = tracking?.driver;
  const arrived = hasDriverArrived(current);
  const minutesAway = tracking && current.status !== 'PENDING' && !arrived ? estimateMinutesAway(tracking) : undefined;
  const canCancel = current.status === 'PENDING' || current.status === 'ASSIGNED' || current.status === 'DRIVER_ON_WAY';

  return (
    <div className="ride-screen">
      <section className={arrived ? 'card status-card status-card-arrived' : 'card status-card'} aria-live="polite">
        <h1>{getRideStatusLabel(current)}</h1>
        {current.status === 'PENDING' ? (
          <p className="searching">
            <span className="pulse" aria-hidden="true" /> Trimitem comanda celor mai apropiați șoferi.
          </p>
        ) : null}
        {arrived ? (
          <p>
            Mașina te așteaptă la punctul de ridicare
            {current.arrivedAt ? ` din ${formatTime(current.arrivedAt)}` : ''}.
          </p>
        ) : null}
        {minutesAway !== undefined ? (
          <p>
            {current.status === 'IN_PROGRESS' ? 'Ajungi în' : 'Ajunge în'} aprox. <strong>{minutesAway} min</strong>
          </p>
        ) : null}
      </section>

      {tracking ? <TrackingMap trackingState={tracking} /> : null}

      {driver || current.driverName ? (
        <section className="card driver-card">
          <div>
            <strong>{driver?.fullName ?? current.driverName}</strong>
            {driver?.vehiclePlate ?? current.vehiclePlate ? (
              <span className="plate">{driver?.vehiclePlate ?? current.vehiclePlate}</span>
            ) : null}
          </div>
          {driver?.phone ? (
            <a className="primary-button call-button" href={toTelUrl(driver.phone)}>
              Sună șoferul
            </a>
          ) : null}
        </section>
      ) : null}

      <section className="card route-card">
        <div className="route-point">
          <span className="route-dot route-dot-start" aria-hidden="true" />
          <span>{current.pickupAddress}</span>
        </div>
        <div className="route-point">
          <span className="route-dot route-dot-end" aria-hidden="true" />
          <span>{current.dropoffAddress}</span>
        </div>
        <div className="route-meta">
          <strong>{formatMoney(current.price)}</strong>
          <span className="muted">{paymentLabels[current.paymentMethod ?? 'CASH'] ?? current.paymentMethod}</span>
        </div>
      </section>

      {canCancel ? (
        confirmingCancel ? (
          <section className="card confirm-card">
            <p>
              <strong>Sigur anulezi cursa?</strong>
              {current.status === 'DRIVER_ON_WAY' ? ' Șoferul este deja în drum spre tine.' : ''}
            </p>
            {cancelMutation.error instanceof Error ? <div className="error-box">{cancelMutation.error.message}</div> : null}
            <div className="actions-row">
              <button type="button" className="danger-button" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>
                {cancelMutation.isPending ? 'Se anulează...' : 'Da, anulează'}
              </button>
              <button type="button" className="secondary-button" onClick={() => setConfirmingCancel(false)}>
                Nu
              </button>
            </div>
          </section>
        ) : (
          <button type="button" className="ghost-button" onClick={() => setConfirmingCancel(true)}>
            Anulează cursa
          </button>
        )
      ) : null}
    </div>
  );
};

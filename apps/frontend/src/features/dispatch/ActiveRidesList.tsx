import type { Ride } from '@/types/ride.types';
import { formatCurrency } from '@/utils/formatters';

type ActiveRidesListProps = {
  rides: Ride[];
  selectedRideId?: string;
  onSelectRide?: (rideId: string) => void;
};

export const ActiveRidesList = ({ rides, selectedRideId, onSelectRide }: ActiveRidesListProps) => (
  rides.length === 0 ? (
    <div className="empty-state">Nu există curse în așteptare sau active în acest moment.</div>
  ) : (
    <div className="stack">
      {rides.map((ride) => (
        <button
          key={ride.id}
          type="button"
          className={`hero-kpi ride-list-item ${selectedRideId === ride.id ? 'ride-list-item-active' : ''}`.trim()}
          onClick={() => onSelectRide?.(ride.id)}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <strong>{ride.pickupAddress}</strong>
            <span className={`status-chip status-chip-${ride.status.toLowerCase()}`}>{ride.status}</span>
          </div>
          <div className="muted">{ride.dropoffAddress}</div>
          <div className="muted">
            {ride.driverName ?? 'Așteaptă șofer'} • {formatCurrency(ride.price)}
          </div>
        </button>
      ))}
    </div>
  )
);

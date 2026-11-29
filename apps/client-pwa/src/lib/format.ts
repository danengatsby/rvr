import type { PublicRideTrackingState, Ride } from '@taxi/shared';

export const formatMoney = (value: number) =>
  new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 2 }).format(value);

export const formatDistance = (km: number) => `${km.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} km`;

export const formatDateTime = (value?: string) =>
  value
    ? new Date(value).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '';

export const formatTime = (value?: string) =>
  value ? new Date(value).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) : '';

const statusLabels: Record<Ride['status'], string> = {
  PENDING: 'Căutăm un șofer',
  ASSIGNED: 'Șofer găsit, așteptăm confirmarea',
  DRIVER_ON_WAY: 'Șoferul vine spre tine',
  IN_PROGRESS: 'În drum spre destinație',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
};

export const hasDriverArrived = (ride: Pick<Ride, 'status' | 'arrivedAt'>) =>
  ride.status === 'DRIVER_ON_WAY' && Boolean(ride.arrivedAt);

export const getRideStatusLabel = (ride: Pick<Ride, 'status' | 'arrivedAt'>) =>
  hasDriverArrived(ride) ? 'Șoferul te așteaptă' : statusLabels[ride.status] ?? ride.status;

export const isRideActive = (ride: Pick<Ride, 'status'>) => ride.status !== 'COMPLETED' && ride.status !== 'CANCELLED';

const toRadians = (value: number) => (value * Math.PI) / 180;

const distanceKm = (fromLat: number, fromLng: number, toLat: number, toLng: number) => {
  const deltaLat = toRadians(toLat - fromLat);
  const deltaLng = toRadians(toLng - fromLng);
  const a =
    Math.sin(deltaLat / 2) ** 2 + Math.cos(toRadians(fromLat)) * Math.cos(toRadians(toLat)) * Math.sin(deltaLng / 2) ** 2;

  return 6_371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/**
 * Rough minutes until the driver reaches the client (or the destination). Straight-line distance
 * with a city-speed factor; shown as "aprox." because it is not a routed ETA.
 */
export const estimateMinutesAway = (state: PublicRideTrackingState) => {
  const location = state.lastLocation;
  const ride = state.ride;
  const target =
    ride.status === 'IN_PROGRESS'
      ? { lat: ride.dropoffLat, lng: ride.dropoffLng }
      : { lat: ride.pickupLat, lng: ride.pickupLng };

  if (!location || typeof target.lat !== 'number' || typeof target.lng !== 'number') {
    return undefined;
  }

  const roadKm = distanceKm(location.lat, location.lng, target.lat, target.lng) * 1.3;

  return Math.max(1, Math.round((roadKm / 25) * 60));
};

export const toTelUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

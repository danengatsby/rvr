import type { RideRecord } from '@taxi/shared';

export type NavigationTarget = {
  label: string;
  address: string;
  lat?: number;
  lng?: number;
};

const hasCoordinates = (target: NavigationTarget): target is NavigationTarget & { lat: number; lng: number } =>
  typeof target.lat === 'number' && typeof target.lng === 'number';

/** Before pickup the driver heads to the client; once the ride started, to the destination. */
export const getNavigationTarget = (ride: RideRecord): NavigationTarget =>
  ride.status === 'IN_PROGRESS'
    ? { label: 'destinație', address: ride.dropoffAddress, lat: ride.dropoffLat, lng: ride.dropoffLng }
    : { label: 'client', address: ride.pickupAddress, lat: ride.pickupLat, lng: ride.pickupLng };

// Universal links: they open the installed app on Android and iOS, or the website otherwise.
export const buildGoogleMapsUrl = (target: NavigationTarget) => {
  const destination = hasCoordinates(target) ? `${target.lat},${target.lng}` : target.address;

  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;
};

export const buildWazeUrl = (target: NavigationTarget) =>
  hasCoordinates(target)
    ? `https://waze.com/ul?ll=${target.lat}%2C${target.lng}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(target.address)}&navigate=yes`;

export const buildPhoneUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

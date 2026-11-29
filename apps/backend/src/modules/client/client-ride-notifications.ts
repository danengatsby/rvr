import type { RideRecord } from '@taxi/shared';
import { webPushService, type ClientPushMessage } from '@/services/web-push.service';
import { logger } from '@/utils/logger';

export type ClientRideEvent = 'driver-on-the-way' | 'driver-arrived' | 'completed' | 'cancelled';

const formatPrice = (value: number) => `${value.toFixed(2).replace('.', ',')} RON`;

const describeDriver = (ride: RideRecord) => {
  const name = ride.driverName ?? 'Șoferul';

  return ride.vehiclePlate ? `${name} (${ride.vehiclePlate})` : name;
};

export const buildClientRideMessage = (ride: RideRecord, event: ClientRideEvent): ClientPushMessage => {
  // One tag per ride: each update replaces the previous notification on the phone.
  const base = { tag: `ride:${ride.id}`, data: { rideId: ride.id, event } };

  switch (event) {
    case 'driver-on-the-way':
      return { ...base, title: 'Șoferul vine spre tine', body: `${describeDriver(ride)} a acceptat cursa.` };
    case 'driver-arrived':
      return { ...base, title: 'Șoferul a ajuns', body: `${describeDriver(ride)} te așteaptă la punctul de ridicare.` };
    case 'completed':
      return { ...base, title: 'Cursă finalizată', body: `Total: ${formatPrice(ride.price)}. Spune-ne cum a fost cursa.` };
    case 'cancelled':
      return {
        ...base,
        title: 'Cursa a fost anulată',
        body: 'Ne pare rău, cursa a fost anulată. Poți comanda din nou din aplicație.',
      };
  }
};

/**
 * Push notification to the client who ordered the ride, so they learn about it even with the
 * app closed. Fire-and-forget: a failed push must never fail the driver's or dispatcher's action.
 */
export const notifyClientAboutRide = (ride: RideRecord, event: ClientRideEvent) => {
  if (!ride.clientId) {
    return;
  }

  void webPushService.sendToClient(ride.clientId, buildClientRideMessage(ride, event)).catch((error) => {
    logger.warn('Client ride push failed', { rideId: ride.id, event, error });
  });
};

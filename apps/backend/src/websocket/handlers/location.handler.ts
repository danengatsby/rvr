import type { Server, Socket } from 'socket.io';
import { trackingService } from '@/modules/tracking/tracking.service';
import { driverLocationsRepository } from '@/repositories/driver-locations.repository';
import { driverLocationGateway } from '@/websocket/driver-location.gateway';
import { getAuthenticatedSocketDriverId, getAuthenticatedSocketUser, runWithAuthenticatedSocketTenant } from '@/websocket/auth';

type LocationPayload = {
  driverId: string;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  accuracy?: number;
};

type SocketAck = {
  ok: boolean;
  error?: string;
};

type SocketAckCallback = (response: SocketAck) => void;

const isValidCoordinate = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export const registerLocationHandler = (_io: Server, socket: Socket) => {
  socket.on(
    'driver:location-update',
    async (payload: Partial<LocationPayload>, acknowledge?: SocketAckCallback) => {
      const user = getAuthenticatedSocketUser(socket);
      const driverId = typeof payload.driverId === 'string' ? payload.driverId.trim() : '';

      if (user.role !== 'DRIVER') {
        acknowledge?.({
          ok: false,
          error: 'Doar șoferii autentificați își pot publica locația.',
        });
        return;
      }

      if (driverId !== getAuthenticatedSocketDriverId(socket)) {
        acknowledge?.({
          ok: false,
          error: 'Nu poți publica locația altui șofer.',
        });
        return;
      }

      if (!isValidCoordinate(payload.lat, -90, 90) || !isValidCoordinate(payload.lng, -180, 180)) {
        acknowledge?.({
          ok: false,
          error: 'Coordonatele transmise sunt invalide.',
        });
        return;
      }

      const lat = payload.lat;
      const lng = payload.lng;

      try {
        await runWithAuthenticatedSocketTenant(user, async () => {
          await driverLocationsRepository.create({
            driverId,
            lat,
            lng,
            heading:
              typeof payload.heading === 'number' && Number.isFinite(payload.heading) ? payload.heading : undefined,
            speedKmh:
              typeof payload.speed === 'number' && Number.isFinite(payload.speed) ? payload.speed : undefined,
            accuracyM:
              typeof payload.accuracy === 'number' && Number.isFinite(payload.accuracy)
                ? payload.accuracy
                : undefined,
          });

          const rideId = await trackingService.findTrackedRideIdByDriverId(driverId);

          driverLocationGateway.emitUpdated({
            driverId,
            rideId,
            lat,
            lng,
            heading: payload.heading ?? 0,
          });
          acknowledge?.({ ok: true });
        });
      } catch (error) {
        acknowledge?.({
          ok: false,
          error: error instanceof Error ? error.message : 'Nu am putut publica locația șoferului.',
        });
      }
    }
  );
};

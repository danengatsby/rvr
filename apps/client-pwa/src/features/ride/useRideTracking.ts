import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicRideTrackingState, Ride } from '@taxi/shared';
import { apiService } from '@/services/api';
import { createTrackingSocket } from '@/services/socket';

type TrackingTransport = 'idle' | 'connecting' | 'live' | 'polling';

/**
 * Live state of the client's active ride: a socket pushes driver position and status changes;
 * when it is unavailable the state is polled instead.
 */
export const useRideTracking = (rideId: string | undefined) => {
  const queryClient = useQueryClient();
  const [transport, setTransport] = useState<TrackingTransport>('idle');
  const trackingKey = ['client-ride-tracking', rideId] as const;

  const trackingQuery = useQuery({
    queryKey: trackingKey,
    queryFn: () => apiService.getRideTrackingState(rideId!),
    enabled: Boolean(rideId),
    refetchInterval: rideId ? (transport === 'live' ? 60_000 : 10_000) : false,
    retry: false,
  });
  const token = trackingQuery.data?.token;

  useEffect(() => {
    if (!rideId || !token) {
      setTransport(rideId ? 'polling' : 'idle');
      return;
    }

    const socket = createTrackingSocket();
    const update = (
      updater: PublicRideTrackingState | ((current: PublicRideTrackingState | undefined) => PublicRideTrackingState | undefined)
    ) => queryClient.setQueryData<PublicRideTrackingState | undefined>(['client-ride-tracking', rideId], updater);

    socket.on('connect', () => {
      setTransport('connecting');
      socket.emit('join:tracking', { token }, (ack?: { ok?: boolean }) => {
        setTransport(ack?.ok ? 'live' : 'polling');
      });
    });
    socket.on('tracking:state', (state: PublicRideTrackingState) => {
      setTransport('live');
      update(state);
    });
    socket.on('ride:updated', (ride: Ride) => {
      setTransport('live');
      update((current) =>
        current
          ? {
              ...current,
              ride,
              driver:
                ride.driverId && (ride.driverName ?? current.driver?.fullName)
                  ? {
                      id: ride.driverId,
                      fullName: ride.driverName ?? current.driver!.fullName,
                      phone: current.driver?.phone,
                      vehiclePlate: ride.vehiclePlate ?? current.driver?.vehiclePlate,
                    }
                  : current.driver,
            }
          : current
      );
      void queryClient.invalidateQueries({ queryKey: ['client-rides'] });
    });
    socket.on('driver:location', (payload: { lat: number; lng: number; heading?: number }) => {
      setTransport('live');
      update((current) =>
        current
          ? { ...current, lastLocation: { ...payload, recordedAt: new Date().toISOString() } }
          : current
      );
    });
    socket.on('ride:cancelled', () => {
      void queryClient.invalidateQueries({ queryKey: ['client-rides'] });
      void queryClient.invalidateQueries({ queryKey: ['client-ride-tracking', rideId] });
    });
    socket.on('tracking:invalid', () => {
      setTransport('polling');
      void queryClient.invalidateQueries({ queryKey: ['client-ride-tracking', rideId] });
    });
    socket.on('connect_error', () => setTransport('polling'));
    socket.on('disconnect', () => setTransport('polling'));
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.close();
    };
  }, [rideId, token, queryClient]);

  return { tracking: trackingQuery.data, isLoading: trackingQuery.isPending && Boolean(rideId), transport };
};

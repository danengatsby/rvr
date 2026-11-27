import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RideCancelReason } from '@taxi/shared';
import { patchRideInActiveQueries, patchRideInListQueries } from '@/features/rides/rideQueryCache';
import { apiService } from '@/services/api';
import { getSocket } from '@/services/socket';
import { queryKeys } from '@/shared/queryKeys';
import { useAuthStore } from '@/store/authStore';
import type { Ride } from '@/types/ride.types';

const refreshOperationalSnapshots = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.dispatch.overview() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
  ]);

export const useActiveRides = () => {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const query = useQuery({
    queryKey: queryKeys.rides.active(),
    queryFn: () => apiService.getActiveRides(),
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const socket = getSocket(accessToken);
    const handleRideUpdated = (ride: Ride) => {
      patchRideInActiveQueries(queryClient, ride);
      patchRideInListQueries(queryClient, ride);
      void refreshOperationalSnapshots(queryClient);
    };
    const invalidateOverview = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.dispatch.overview() });
    };

    socket.on('ride:reassigned', invalidateOverview);
    socket.on('ride:cancelled', invalidateOverview);
    socket.on('ride:updated', handleRideUpdated);

    return () => {
      socket.off('ride:reassigned', invalidateOverview);
      socket.off('ride:cancelled', invalidateOverview);
      socket.off('ride:updated', handleRideUpdated);
    };
  }, [accessToken, queryClient]);

  const reassign = useMutation({
    mutationFn: ({ rideId, driverId, reason }: { rideId: string; driverId: string; reason: string }) =>
      apiService.reassignRide(rideId, { driverId, reason }),
    onSuccess: (ride) => {
      patchRideInActiveQueries(queryClient, ride);
      patchRideInListQueries(queryClient, ride);
      void queryClient.invalidateQueries({ queryKey: queryKeys.dispatch.overview() });
    },
  });

  const cancel = useMutation({
    mutationFn: ({ rideId, reason, notes }: { rideId: string; reason: RideCancelReason; notes?: string }) =>
      apiService.cancelRide(rideId, { reason, notes }),
    onSuccess: (ride) => {
      patchRideInActiveQueries(queryClient, ride);
      patchRideInListQueries(queryClient, ride);
      void refreshOperationalSnapshots(queryClient);
    },
  });

  return {
    ...query,
    reassign,
    cancel,
  };
};

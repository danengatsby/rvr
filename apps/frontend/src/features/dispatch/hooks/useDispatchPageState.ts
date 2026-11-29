import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { patchRideInActiveQueries } from '@/features/rides/rideQueryCache';
import { useActiveRides } from '@/hooks/useActiveRides';
import { apiService } from '@/services/api';
import { getSocket } from '@/services/socket';
import { queryKeys } from '@/shared/queryKeys';
import { useAuthStore } from '@/store/authStore';
import type { Driver } from '@/types/driver.types';
import type { DispatcherRideCreateSchema } from '@taxi/shared';
import {
  DISPATCH_ALL_DRIVERS_FILTER,
  DISPATCH_ALL_ZONES_FILTER,
  DISPATCH_UNASSIGNED_DRIVER_FILTER,
  DISPATCH_UNZONED_FILTER,
  getDispatchRideZoneLabel,
  matchesDispatchRideDriverFilter,
  matchesDispatchRideStatusFilter,
  matchesDispatchRideWaitFilter,
  matchesDispatchRideZoneFilter,
  parseDispatchIdParam,
  parseDispatchRideDriverFilter,
  parseDispatchRideStatusFilter,
  parseDispatchRideWaitFilter,
  parseDispatchRideZoneFilter,
  type DispatchRideStatusFilter,
  type DispatchRideWaitFilter,
} from '../dispatchOverviewUi';
import { getNextDispatchSelectedRideId, getUpdatedDispatchSearchParams } from '../dispatchPageState.utils';
import { useDispatchOverview } from './useDispatchOverview';

type DriverStatusEvent = {
  driverId: string;
  status: Driver['status'];
};

type DriverLocationEvent = {
  driverId: string;
  lat: number;
  lng: number;
};

const invalidateOperationalQueries = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.dispatch.overview() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.rides.listRoot() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
  ]);

export const useDispatchPageState = () => {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [searchParams, setSearchParams] = useSearchParams();
  const [liveDriverStatuses, setLiveDriverStatuses] = useState<Record<string, Driver['status']>>({});
  const [liveDriverLocations, setLiveDriverLocations] = useState<
    Record<string, Pick<Driver, 'currentLat' | 'currentLng'>>
  >({});

  const activeRidesState = useActiveRides();
  const overviewQuery = useDispatchOverview();
  const driversQuery = useQuery({
    queryKey: queryKeys.dispatch.drivers(),
    queryFn: () => apiService.getDrivers({ pageSize: 100 }),
    refetchInterval: 15_000,
  });
  const createRideMutation = useMutation({
    mutationFn: (payload: DispatcherRideCreateSchema) => apiService.createRide(payload),
    onSuccess: (ride) => {
      patchRideInActiveQueries(queryClient, ride);
      void invalidateOperationalQueries(queryClient);
    },
  });

  useEffect(() => {
    if (!accessToken) {
      setLiveDriverStatuses({});
      setLiveDriverLocations({});
      return;
    }

    const socket = getSocket(accessToken);
    const joinDispatchRoom = () => {
      socket.emit('dispatch:join');
    };
    const handleDriverStatus = (payload: DriverStatusEvent) => {
      setLiveDriverStatuses((currentStatuses) => ({
        ...currentStatuses,
        [payload.driverId]: payload.status,
      }));
      void queryClient.invalidateQueries({ queryKey: queryKeys.dispatch.overview() });
    };
    const handleDriverLocation = (payload: DriverLocationEvent) => {
      setLiveDriverLocations((currentLocations) => ({
        ...currentLocations,
        [payload.driverId]: {
          currentLat: payload.lat,
          currentLng: payload.lng,
        },
      }));
    };

    socket.on('connect', joinDispatchRoom);
    socket.on('driver:status', handleDriverStatus);
    socket.on('driver:location', handleDriverLocation);

    if (!socket.connected) {
      socket.connect();
    } else {
      joinDispatchRoom();
    }

    return () => {
      socket.off('connect', joinDispatchRoom);
      socket.off('driver:status', handleDriverStatus);
      socket.off('driver:location', handleDriverLocation);
    };
  }, [accessToken, queryClient]);

  const rideStatusFilter = parseDispatchRideStatusFilter(searchParams.get('rideStatus'));
  const rideWaitFilter = parseDispatchRideWaitFilter(searchParams.get('rideWait'));
  const driverFilter = parseDispatchRideDriverFilter(searchParams.get('driverId'));
  const zoneFilter = parseDispatchRideZoneFilter(searchParams.get('zone'));
  const selectedRideId = parseDispatchIdParam(searchParams.get('rideId'));
  const historyRideId = parseDispatchIdParam(searchParams.get('historyRideId'));
  const serverSideActiveRideFilters = {
    status: rideStatusFilter === 'all' ? undefined : rideStatusFilter,
    driverId: driverFilter === DISPATCH_ALL_DRIVERS_FILTER ? undefined : driverFilter,
    zone: zoneFilter === DISPATCH_ALL_ZONES_FILTER ? undefined : zoneFilter,
  };
  const hasServerSideActiveRideFilters = Object.values(serverSideActiveRideFilters).some(Boolean);
  const filteredActiveRidesQuery = useQuery({
    queryKey: queryKeys.rides.active(serverSideActiveRideFilters),
    queryFn: () => apiService.getActiveRides(serverSideActiveRideFilters),
    enabled: hasServerSideActiveRideFilters,
    placeholderData: (previousData) => previousData ?? activeRidesState.data,
    refetchInterval: hasServerSideActiveRideFilters ? 15_000 : false,
  });
  const isPending =
    driversQuery.isPending ||
    activeRidesState.isPending ||
    (hasServerSideActiveRideFilters && filteredActiveRidesQuery.isPending);
  const hasError =
    driversQuery.isError ||
    activeRidesState.isError ||
    (hasServerSideActiveRideFilters && filteredActiveRidesQuery.isError);
  const error = driversQuery.error ?? activeRidesState.error ?? filteredActiveRidesQuery.error;
  const activeDrivers = (driversQuery.data ?? []).map((driver) => ({
    ...driver,
    status: liveDriverStatuses[driver.id] ?? driver.status,
    currentLat: liveDriverLocations[driver.id]?.currentLat ?? driver.currentLat,
    currentLng: liveDriverLocations[driver.id]?.currentLng ?? driver.currentLng,
  }));
  const dispatchRides = activeRidesState.data ?? [];
  const visibleDispatchRidesBase = hasServerSideActiveRideFilters
    ? filteredActiveRidesQuery.data ?? []
    : dispatchRides;
  const assignmentRationaleByRideId = overviewQuery.data?.assignmentRationaleByRideId ?? {};
  const matchesRideFilters = (
    ride: (typeof dispatchRides)[number],
    overrides?: {
      rideStatusFilter?: DispatchRideStatusFilter;
      rideWaitFilter?: DispatchRideWaitFilter;
      driverFilter?: string;
      zoneFilter?: string;
    }
  ) =>
    matchesDispatchRideStatusFilter(ride.status, overrides?.rideStatusFilter ?? rideStatusFilter) &&
    matchesDispatchRideWaitFilter(ride.status, ride.createdAt, overrides?.rideWaitFilter ?? rideWaitFilter) &&
    matchesDispatchRideDriverFilter(ride.driverId, overrides?.driverFilter ?? driverFilter) &&
    matchesDispatchRideZoneFilter(ride, overrides?.zoneFilter ?? zoneFilter);

  const ridesMatchingCurrentFilters = visibleDispatchRidesBase.filter((ride) => matchesRideFilters(ride));
  const ridesMatchingFiltersExceptDriver = dispatchRides.filter((ride) =>
    matchesRideFilters(ride, { driverFilter: DISPATCH_ALL_DRIVERS_FILTER })
  );
  const ridesMatchingFiltersExceptZone = dispatchRides.filter((ride) =>
    matchesRideFilters(ride, { zoneFilter: DISPATCH_ALL_ZONES_FILTER })
  );
  const filteredDispatchRides = ridesMatchingCurrentFilters;
  const filteredPendingRides = (overviewQuery.data?.pendingRides ?? []).filter((ride) => matchesRideFilters(ride));
  const filteredDispatchRideIds = filteredDispatchRides.map((ride) => ride.id);
  const selectedRide = filteredDispatchRides.find((ride) => ride.id === selectedRideId);
  const rideStatusFilterCounts = {
    all: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideStatusFilter: 'all' })).length,
    PENDING: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideStatusFilter: 'PENDING' })).length,
    ASSIGNED: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideStatusFilter: 'ASSIGNED' })).length,
    DRIVER_ON_WAY: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideStatusFilter: 'DRIVER_ON_WAY' })).length,
    IN_PROGRESS: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideStatusFilter: 'IN_PROGRESS' })).length,
  } satisfies Record<DispatchRideStatusFilter, number>;
  const rideWaitFilterCounts = {
    all: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideWaitFilter: 'all' })).length,
    over_5m: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideWaitFilter: 'over_5m' })).length,
    over_10m: dispatchRides.filter((ride) => matchesRideFilters(ride, { rideWaitFilter: 'over_10m' })).length,
  } satisfies Record<DispatchRideWaitFilter, number>;
  const driverRideCounts = ridesMatchingFiltersExceptDriver.reduce<Map<string, number>>((counts, ride) => {
    const key = ride.driverId ?? DISPATCH_UNASSIGNED_DRIVER_FILTER;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts;
  }, new Map());
  const zoneRideCounts = ridesMatchingFiltersExceptZone.reduce<Map<string, number>>((counts, ride) => {
    const key = getDispatchRideZoneLabel(ride) ?? DISPATCH_UNZONED_FILTER;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts;
  }, new Map());
  const driverDirectory = new Map<string, string>();
  const zoneDirectory = new Set<string>();

  activeDrivers.forEach((driver) => {
    driverDirectory.set(driver.id, driver.fullName);
  });

  ridesMatchingFiltersExceptDriver.forEach((ride) => {
    if (!ride.driverId || driverDirectory.has(ride.driverId)) {
      return;
    }

    driverDirectory.set(ride.driverId, ride.driverName?.trim() || `Șofer ${ride.driverId.slice(-6).toUpperCase()}`);
  });

  ridesMatchingFiltersExceptZone.forEach((ride) => {
    const zoneLabel = getDispatchRideZoneLabel(ride);

    if (zoneLabel) {
      zoneDirectory.add(zoneLabel);
    }
  });

  const driverFilterOptions = [
    {
      value: DISPATCH_ALL_DRIVERS_FILTER,
      label: 'Toți șoferii',
      count: ridesMatchingFiltersExceptDriver.length,
    },
    {
      value: DISPATCH_UNASSIGNED_DRIVER_FILTER,
      label: 'Fără șofer',
      count: driverRideCounts.get(DISPATCH_UNASSIGNED_DRIVER_FILTER) ?? 0,
    },
    ...Array.from(driverDirectory.entries())
      .sort((left, right) => left[1].localeCompare(right[1], 'ro'))
      .map(([driverId, label]) => ({
        value: driverId,
        label,
        count: driverRideCounts.get(driverId) ?? 0,
      })),
  ];
  const zoneFilterOptions = [
    {
      value: DISPATCH_ALL_ZONES_FILTER,
      label: 'Toate zonele',
      count: ridesMatchingFiltersExceptZone.length,
    },
    {
      value: DISPATCH_UNZONED_FILTER,
      label: 'Fără zonă',
      count: zoneRideCounts.get(DISPATCH_UNZONED_FILTER) ?? 0,
    },
    ...Array.from(zoneDirectory.values())
      .sort((left, right) => left.localeCompare(right, 'ro'))
      .map((zoneName) => ({
        value: zoneName,
        label: zoneName,
        count: zoneRideCounts.get(zoneName) ?? 0,
      })),
  ];

  if (
    driverFilter !== DISPATCH_ALL_DRIVERS_FILTER &&
    driverFilter !== DISPATCH_UNASSIGNED_DRIVER_FILTER &&
    !driverFilterOptions.some((option) => option.value === driverFilter)
  ) {
    driverFilterOptions.push({
      value: driverFilter,
      label: `Șofer selectat (${driverFilter.slice(-6).toUpperCase()})`,
      count: driverRideCounts.get(driverFilter) ?? 0,
    });
  }

  if (
    zoneFilter !== DISPATCH_ALL_ZONES_FILTER &&
    zoneFilter !== DISPATCH_UNZONED_FILTER &&
    !zoneFilterOptions.some((option) => option.value === zoneFilter)
  ) {
    zoneFilterOptions.push({
      value: zoneFilter,
      label: `Zona selectată (${zoneFilter})`,
      count: zoneRideCounts.get(zoneFilter) ?? 0,
    });
  }

  const hasNonDefaultDetailFilters =
    rideStatusFilter !== 'all' ||
    rideWaitFilter !== 'all' ||
    driverFilter !== DISPATCH_ALL_DRIVERS_FILTER ||
    zoneFilter !== DISPATCH_ALL_ZONES_FILTER;

  const filteredQueueEmptyState =
    filteredPendingRides.length > 0
      ? ''
      : hasNonDefaultDetailFilters
        ? 'Nu există curse pending pentru combinația curentă de filtre.'
        : 'Nu există curse pending în acest moment.';
  const filteredActiveEmptyState =
    filteredDispatchRides.length > 0
      ? ''
      : hasNonDefaultDetailFilters
        ? 'Nu există curse pentru combinația curentă de filtre.'
        : 'Nu există curse pending sau active în acest moment.';

  const updateRideParam = (paramName: 'rideId' | 'historyRideId', nextRideId?: string) => {
    setSearchParams(
      (currentParams) => getUpdatedDispatchSearchParams(currentParams, { [paramName]: nextRideId }),
      { replace: true }
    );
  };

  const updateSelectedRideId = (nextRideId?: string) => {
    updateRideParam('rideId', nextRideId);
  };

  const updateHistoryRideId = (nextRideId?: string) => {
    updateRideParam('historyRideId', nextRideId);
  };

  const updateRideStatusFilter = (nextFilter: DispatchRideStatusFilter) => {
    setSearchParams(
      (currentParams) => getUpdatedDispatchSearchParams(currentParams, { rideStatus: nextFilter }),
      { replace: true }
    );
  };

  const updateRideWaitFilter = (nextFilter: DispatchRideWaitFilter) => {
    setSearchParams(
      (currentParams) => getUpdatedDispatchSearchParams(currentParams, { rideWait: nextFilter }),
      { replace: true }
    );
  };

  const updateDriverFilter = (nextDriverId: string) => {
    setSearchParams(
      (currentParams) => getUpdatedDispatchSearchParams(currentParams, { driverId: nextDriverId }),
      { replace: true }
    );
  };

  const updateZoneFilter = (nextZone: string) => {
    setSearchParams(
      (currentParams) => getUpdatedDispatchSearchParams(currentParams, { zone: nextZone }),
      { replace: true }
    );
  };

  useEffect(() => {
    if (activeRidesState.isPending || activeRidesState.isError) {
      return;
    }

    const nextSelectedRideId = getNextDispatchSelectedRideId(filteredDispatchRideIds, selectedRideId);

    if (nextSelectedRideId !== selectedRideId) {
      updateSelectedRideId(nextSelectedRideId);
    }
  }, [activeRidesState.isError, activeRidesState.isPending, filteredDispatchRideIds, selectedRideId]);

  return {
    activeDrivers,
    activeRidesState,
    createRideMutation,
    driverFilter,
    driverFilterOptions,
    error,
    filteredActiveEmptyState,
    filteredDispatchRides,
    filteredPendingRides,
    filteredQueueEmptyState,
    hasError,
    historyRideId,
    isPending,
    overviewQuery,
    rideStatusFilter,
    rideStatusFilterCounts,
    rideWaitFilter,
    rideWaitFilterCounts,
    selectedRide,
    selectedRideId,
    zoneFilter,
    zoneFilterOptions,
    updateHistoryRideId,
    updateDriverFilter,
    updateRideStatusFilter,
    updateRideWaitFilter,
    updateZoneFilter,
    updateSelectedRideId,
  };
};

import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/queryKeys';
import type { ActiveRideFilters, PaginatedResponse, RideListFilters } from '@/types/api.types';
import type { Ride } from '@/types/ride.types';

const ACTIVE_RIDE_STATUSES = new Set<Ride['status']>(['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS']);
const UNASSIGNED_DRIVER_FILTER = 'unassigned';
const UNZONED_FILTER = 'no_zone';

const normalizeSearchValue = (value?: string) => value?.trim().toLowerCase() ?? '';

const matchesRideSearch = (ride: Ride, search?: string) => {
  const normalizedSearch = normalizeSearchValue(search);

  if (!normalizedSearch) {
    return true;
  }

  return [
    ride.id,
    ride.id.slice(-6),
    ride.pickupAddress,
    ride.dropoffAddress,
    ride.driverName,
    ride.clientName,
    ride.clientPhone,
    ride.vehiclePlate,
    ride.zoneName,
  ]
    .filter(Boolean)
    .some((value) => normalizeSearchValue(value).includes(normalizedSearch));
};

const matchesRideListFilters = (ride: Ride, filters?: RideListFilters) => {
  if (filters?.status && ride.status !== filters.status) {
    return false;
  }

  return matchesRideSearch(ride, filters?.search);
};

const matchesActiveRideFilters = (ride: Ride, filters?: ActiveRideFilters) => {
  if (!ACTIVE_RIDE_STATUSES.has(ride.status)) {
    return false;
  }

  if (!matchesRideListFilters(ride, filters)) {
    return false;
  }

  if (filters?.driverId) {
    if (filters.driverId === UNASSIGNED_DRIVER_FILTER) {
      return !ride.driverId;
    }

    if (ride.driverId !== filters.driverId) {
      return false;
    }
  }

  if (filters?.zone) {
    const rideZone = normalizeSearchValue(ride.zoneName ?? ride.zone);

    if (filters.zone === UNZONED_FILTER) {
      return rideZone.length === 0;
    }

    return rideZone === normalizeSearchValue(filters.zone);
  }

  return true;
};

const sortRidesByCreatedAtDesc = (rides: Ride[]) =>
  [...rides].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());

export const patchRideInActiveQueries = (queryClient: QueryClient, ride: Ride) => {
  queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeys.rides.activeRoot() })
    .forEach((query) => {
      const filters = (query.queryKey[2] ?? {}) as ActiveRideFilters;

      queryClient.setQueryData<Ride[]>(query.queryKey, (currentRides) => {
        if (!currentRides) {
          return currentRides;
        }

        const existingRide = currentRides.find((currentRide) => currentRide.id === ride.id);
        const matchesFilters = matchesActiveRideFilters(ride, filters);

        if (!existingRide && !matchesFilters) {
          return currentRides;
        }

        const nextRides = currentRides.filter((currentRide) => currentRide.id !== ride.id);

        if (matchesFilters) {
          nextRides.unshift(ride);
        }

        return sortRidesByCreatedAtDesc(nextRides);
      });
    });
};

export const patchRideInListQueries = (queryClient: QueryClient, ride: Ride) => {
  queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeys.rides.listRoot() })
    .forEach((query) => {
      const filters = (query.queryKey[2] ?? {}) as RideListFilters;

      queryClient.setQueryData<PaginatedResponse<Ride>>(query.queryKey, (currentPage) => {
        if (!currentPage) {
          return currentPage;
        }

        const rideIndex = currentPage.items.findIndex((currentRide) => currentRide.id === ride.id);

        if (rideIndex === -1) {
          return currentPage;
        }

        if (!matchesRideListFilters(ride, filters)) {
          return {
            ...currentPage,
            items: currentPage.items.filter((currentRide) => currentRide.id !== ride.id),
            total: Math.max(0, currentPage.total - 1),
          };
        }

        const nextItems = [...currentPage.items];
        nextItems[rideIndex] = ride;

        return {
          ...currentPage,
          items: nextItems,
        };
      });
    });
};

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Ride, RideStatus } from '@/types/ride.types';

const DEFAULT_PAGE_SIZE = 25;

export const useRidesPageState = () => {
  const [status, setStatus] = useState<RideStatus | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim());
  const filters = useMemo(
    () => ({
      page,
      pageSize,
      status: status || undefined,
      search: deferredSearch || undefined,
    }),
    [deferredSearch, page, pageSize, status]
  );

  const ridesQuery = useQuery({
    queryKey: queryKeys.rides.list(filters),
    queryFn: () => apiService.getRides(filters),
    placeholderData: (previousData) => previousData,
  });

  const ridesPage = ridesQuery.data ?? {
    items: [],
    total: 0,
    page,
    pageSize,
  };
  const rides = ridesPage.items;
  const totalPages = Math.max(1, Math.ceil(ridesPage.total / ridesPage.pageSize || 1));

  useEffect(() => {
    setPage(1);
  }, [pageSize, search, status]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (!rides.length) {
      setSelectedRideId(null);
      return;
    }

    if (!selectedRideId || !rides.some((ride) => ride.id === selectedRideId)) {
      setSelectedRideId(rides[0].id);
    }
  }, [rides, selectedRideId]);

  const selectedRide = rides.find((ride) => ride.id === selectedRideId) ?? rides[0] ?? null;
  const hasActiveFilters = Boolean(status || search.trim());

  return {
    currentPage: ridesPage.page,
    hasActiveFilters,
    page,
    pageSize,
    rides,
    ridesPage,
    ridesQuery,
    search,
    selectedRide,
    setPage,
    setPageSize,
    setSearch,
    setSelectedRideId,
    setStatus,
    status,
    totalPages,
  };
};

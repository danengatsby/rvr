import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';

export const useDashboardPageData = () =>
  useQuery({
    queryKey: queryKeys.dashboard.summary(),
    queryFn: () => apiService.getDashboardSummary(),
    refetchInterval: 10_000,
  });

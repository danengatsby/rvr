import { useQuery } from '@tanstack/react-query';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';

export const useDispatchOverview = () =>
  useQuery({
    queryKey: queryKeys.dispatch.overview(),
    queryFn: () => apiService.getDispatchOverview(),
    refetchInterval: 15_000,
  });

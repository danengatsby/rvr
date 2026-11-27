import { useQuery } from '@tanstack/react-query';
import type { PublicMapConfig } from '@/types/api.types';
import { apiService } from '@/services/api';
import { defaultMapConfig } from '@/services/maps';

export const useMapConfig = () =>
  useQuery<PublicMapConfig>({
    queryKey: ['map-config'],
    queryFn: () => apiService.getMapConfig(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: false,
    initialData: defaultMapConfig,
  });

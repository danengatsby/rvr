import { useMapConfig } from '@/hooks/useMapConfig';
import { getDefaultMapViewport } from '@/services/maps';

export const useMap = () => {
  const { data: mapConfig } = useMapConfig();
  const viewport = getDefaultMapViewport(mapConfig);

  return {
    ...viewport,
    mapConfig,
    hasMapsKey: Boolean(import.meta.env.VITE_GOOGLE_MAPS_KEY),
  };
};

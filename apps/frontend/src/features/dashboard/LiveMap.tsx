import { MapView } from '@/components/shared/MapView';
import type { MapMarker } from '@/types/api.types';

type LiveMapProps = {
  markers: MapMarker[];
};

export const LiveMap = ({ markers }: LiveMapProps) => (
  <MapView
    markers={markers}
    title="Harta flotei"
    subtitle="Ultimele poziții ale șoferilor, actualizate automat."
  />
);

import { MapView } from '@/components/shared/MapView';
import type { MapMarker } from '@/types/api.types';

type LiveMapProps = {
  markers: MapMarker[];
};

export const LiveMap = ({ markers }: LiveMapProps) => (
  <MapView
    markers={markers}
    title="Hartă live flotă • municipiul Iași"
    subtitle="Pregătită pentru integrarea cu Leaflet sau Google Maps."
  />
);

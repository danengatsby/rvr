import type { MapMarker } from '@/types/api.types';
import { MapView } from '@/components/shared/MapView';
import { useMapConfig } from '@/hooks/useMapConfig';
import type { Driver } from '@/types/driver.types';
import { driverStatusLabel, labelFor } from '@/utils/labels';

type DispatchMapProps = {
  drivers: Driver[];
  title?: string;
  subtitle?: string;
  size?: 'default' | 'tall';
};

const getMarkerStatus = (status: Driver['status']): MapMarker['status'] => {
  if (status === 'DISPONIBIL') {
    return 'online';
  }

  if (status === 'DRIVER_ON_WAY' || status === 'IN_CURSA') {
    return 'warning';
  }

  return 'danger';
};

export const DispatchMap = ({
  drivers,
  title,
  subtitle = 'Poziții proiectate din ultimele coordonate cunoscute din backend și din evenimentele live Socket.IO.',
  size = 'tall',
}: DispatchMapProps) => {
  const { data: mapConfig } = useMapConfig();
  const markers: MapMarker[] = drivers.map((driver) => ({
    id: driver.id,
    label: `${driver.fullName} • ${driver.currentVehiclePlate ?? 'fără vehicul'} • ${labelFor(driverStatusLabel, driver.status)}`,
    lat: driver.currentLat ?? mapConfig.center.lat,
    lng: driver.currentLng ?? mapConfig.center.lng,
    status: getMarkerStatus(driver.status),
  }));

  return (
    <MapView
      markers={markers}
      title={title ?? `Dispecerat live • ${mapConfig.label}`}
      subtitle={subtitle}
      size={size}
    />
  );
};

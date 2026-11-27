import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { useEffect } from 'react';
import type { PublicRideTrackingState } from '@taxi/shared';
import { useMapConfig } from '@/hooks/useMapConfig';
import { getDefaultMapViewport } from '@/services/maps';

type TrackingMapProps = {
  trackingState: PublicRideTrackingState;
};

const TrackingViewport = ({ points }: { points: [number, number][] }) => {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) {
      return;
    }

    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }

    map.fitBounds(points, {
      padding: [40, 40],
    });
  }, [map, points]);

  return null;
};

export const TrackingMap = ({ trackingState }: TrackingMapProps) => {
  const { data: mapConfig } = useMapConfig();
  const { center, zoom } = getDefaultMapViewport(mapConfig);
  const pickupPoint =
    trackingState.ride.pickupLat && trackingState.ride.pickupLng
      ? ([trackingState.ride.pickupLat, trackingState.ride.pickupLng] as [number, number])
      : null;
  const dropoffPoint =
    trackingState.ride.dropoffLat && trackingState.ride.dropoffLng
      ? ([trackingState.ride.dropoffLat, trackingState.ride.dropoffLng] as [number, number])
      : null;
  const driverPoint =
    trackingState.lastLocation?.lat && trackingState.lastLocation?.lng
      ? ([trackingState.lastLocation.lat, trackingState.lastLocation.lng] as [number, number])
      : null;
  const points = [pickupPoint, dropoffPoint, driverPoint].filter(Boolean) as [number, number][];
  const routePoints = [pickupPoint, dropoffPoint].filter(Boolean) as [number, number][];

  return (
    <div className="tracking-map-shell">
      <MapContainer
        key={`${center.lat}-${center.lng}-${zoom}`}
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom
        className="leaflet-map tracking-map"
      >
        <TrackingViewport points={points} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {routePoints.length === 2 ? (
          <Polyline positions={routePoints} pathOptions={{ color: '#1d9e75', weight: 4, opacity: 0.65 }} />
        ) : null}

        {pickupPoint ? (
          <CircleMarker center={pickupPoint} radius={10} pathOptions={{ color: '#0f766e', fillColor: '#14b8a6', fillOpacity: 0.95, weight: 3 }}>
            <Tooltip direction="top">Preluare</Tooltip>
          </CircleMarker>
        ) : null}

        {dropoffPoint ? (
          <CircleMarker center={dropoffPoint} radius={10} pathOptions={{ color: '#b45309', fillColor: '#f59e0b', fillOpacity: 0.95, weight: 3 }}>
            <Tooltip direction="top">Destinație</Tooltip>
          </CircleMarker>
        ) : null}

        {driverPoint ? (
          <CircleMarker center={driverPoint} radius={11} pathOptions={{ color: '#1d4ed8', fillColor: '#60a5fa', fillOpacity: 0.95, weight: 3 }}>
            <Tooltip direction="top">Șofer live</Tooltip>
          </CircleMarker>
        ) : null}
      </MapContainer>
    </div>
  );
};

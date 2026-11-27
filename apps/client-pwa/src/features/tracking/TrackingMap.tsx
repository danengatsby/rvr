import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { PublicRideTrackingState } from '@taxi/shared';
import { apiService } from '@/services/api';
import type { PublicMapConfig } from '@/types/api.types';

const defaultMapConfig: PublicMapConfig = {
  center: {
    lat: 47.1585,
    lng: 27.6014,
  },
  zoom: 13,
  bounds: {
    latMin: 47.1085,
    latMax: 47.2085,
    lngMin: 27.5014,
    lngMax: 27.7014,
  },
  label: 'Zona operațională',
};

const getDefaultMapViewport = (config: PublicMapConfig = defaultMapConfig) => ({
  center: config.center,
  zoom: config.zoom,
});

const toPoint = (lat?: number | null, lng?: number | null): [number, number] | null =>
  typeof lat === 'number' && typeof lng === 'number' ? [lat, lng] : null;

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
      padding: [36, 36],
    });
  }, [map, points]);

  return null;
};

type TrackingMapProps = {
  trackingState: PublicRideTrackingState;
};

export const TrackingMap = ({ trackingState }: TrackingMapProps) => {
  const mapConfigQuery = useQuery<PublicMapConfig>({
    queryKey: ['client-map-config'],
    queryFn: () => apiService.getMapConfig(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: false,
    initialData: defaultMapConfig,
  });
  const mapConfig = mapConfigQuery.data ?? defaultMapConfig;
  const { center, zoom } = getDefaultMapViewport(mapConfig);
  const pickupPoint = toPoint(trackingState.ride.pickupLat, trackingState.ride.pickupLng);
  const dropoffPoint = toPoint(trackingState.ride.dropoffLat, trackingState.ride.dropoffLng);
  const driverPoint = toPoint(trackingState.lastLocation?.lat, trackingState.lastLocation?.lng);
  const points = [pickupPoint, dropoffPoint, driverPoint].filter(Boolean) as [number, number][];
  const plannedRoutePoints = [pickupPoint, dropoffPoint].filter(Boolean) as [number, number][];
  const liveRoutePoints =
    trackingState.ride.status === 'IN_PROGRESS'
      ? ([driverPoint, dropoffPoint].filter(Boolean) as [number, number][])
      : ([driverPoint, pickupPoint].filter(Boolean) as [number, number][]);

  return (
    <div className="tracking-map-shell">
      <div className="tracking-map-caption">
        <span className="tracking-label">Hartă live</span>
        <strong>{mapConfig.label}</strong>
      </div>

      <MapContainer
        key={`${center.lat}-${center.lng}-${zoom}`}
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom={false}
        className="leaflet-map tracking-map"
      >
        <TrackingViewport points={points} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {plannedRoutePoints.length === 2 ? (
          <Polyline positions={plannedRoutePoints} pathOptions={{ color: '#94a3b8', weight: 4, opacity: 0.45, dashArray: '8 10' }} />
        ) : null}

        {liveRoutePoints.length === 2 ? (
          <Polyline positions={liveRoutePoints} pathOptions={{ color: '#1d9e75', weight: 5, opacity: 0.8 }} />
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

      {points.length === 0 ? (
        <div className="tracking-map-fallback">Coordonatele live nu sunt disponibile încă. Harta afișează zona operațională implicită.</div>
      ) : null}

      {mapConfigQuery.isError ? (
        <div className="tracking-map-fallback">Configurația publică a hărții nu a putut fi încărcată. Folosim viewport-ul implicit.</div>
      ) : null}
    </div>
  );
};

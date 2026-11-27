import { CircleMarker, MapContainer, Rectangle, TileLayer, Tooltip } from 'react-leaflet';
import type { PathOptions } from 'leaflet';
import type { MapMarker } from '@/types/api.types';
import { useMapConfig } from '@/hooks/useMapConfig';
import { getDefaultMapViewport, getMapBounds } from '@/services/maps';

type MapViewProps = {
  markers: MapMarker[];
  title?: string;
  subtitle?: string;
  size?: 'default' | 'tall';
};

const markerStyles: Record<MapMarker['status'], PathOptions> = {
  online: {
    color: '#0f766e',
    fillColor: '#14b8a6',
    fillOpacity: 0.95,
    weight: 3,
  },
  warning: {
    color: '#b45309',
    fillColor: '#f59e0b',
    fillOpacity: 0.95,
    weight: 3,
  },
  danger: {
    color: '#b91c1c',
    fillColor: '#ef4444',
    fillOpacity: 0.95,
    weight: 3,
  },
};

const legendItems = [
  { label: 'Disponibil', status: 'online' },
  { label: 'În cursă', status: 'warning' },
  { label: 'Offline', status: 'danger' },
] as const;

export const MapView = ({ markers, title = 'Hartă operațională', subtitle, size = 'default' }: MapViewProps) => (
  <MapViewInner markers={markers} title={title} subtitle={subtitle} size={size} />
);

const MapViewInner = ({ markers, title, subtitle, size }: MapViewProps) => {
  const { data: mapConfig } = useMapConfig();
  const { center, zoom } = getDefaultMapViewport(mapConfig);
  const mapBounds = getMapBounds(mapConfig.bounds);
  const mapKey = `${center.lat}-${center.lng}-${zoom}-${mapConfig.bounds.latMin}-${mapConfig.bounds.lngMin}`;

  return (
    <section className="map-surface">
      <div className="map-panel-head">
        <div>
          <h3 style={{ marginTop: 0 }}>{title}</h3>
          {subtitle ? <p className="muted">{subtitle}</p> : null}
        </div>

        <div className="map-legend" aria-label="Legendă hartă">
          {legendItems.map((item) => (
            <span key={item.status} className="map-legend-item">
              <span className={`map-legend-dot map-legend-dot-${item.status}`} />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className={`map-frame${size === 'tall' ? ' map-frame-tall' : ''}`}>
        <MapContainer
          key={mapKey}
          center={[center.lat, center.lng]}
          zoom={zoom}
          scrollWheelZoom={false}
          className={`leaflet-map${size === 'tall' ? ' leaflet-map-tall' : ''}`}
          maxBounds={mapBounds}
          maxBoundsViscosity={0.8}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <Rectangle
            bounds={mapBounds}
            pathOptions={{
              color: '#0f766e',
              dashArray: '6 6',
              fillColor: '#14b8a6',
              fillOpacity: 0.04,
              weight: 1,
            }}
          />

          {markers.map((marker) => (
            <CircleMarker
              key={marker.id}
              center={[marker.lat, marker.lng]}
              radius={8}
              pathOptions={markerStyles[marker.status]}
            >
              <Tooltip direction="top" offset={[0, -12]} className="map-tooltip">
                {marker.label}
              </Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>
    </section>
  );
};

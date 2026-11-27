import type { LatLngBoundsExpression } from 'leaflet';
import type { PublicMapConfig } from '@/types/api.types';

export const defaultMapConfig: PublicMapConfig = {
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

export const getMapBounds = (bounds = defaultMapConfig.bounds): LatLngBoundsExpression => [
  [bounds.latMin, bounds.lngMin],
  [bounds.latMax, bounds.lngMax],
];

export const getIasiMapBounds = () => getMapBounds();

export const getDefaultMapViewport = (config: PublicMapConfig = defaultMapConfig) => ({
  center: config.center,
  zoom: config.zoom,
});

export const estimateRoute = (distanceKm: number) => ({
  etaMin: Math.round(distanceKm * 2.4),
  suggestedFare: Number((distanceKm * 4.8 + 8).toFixed(2)),
});

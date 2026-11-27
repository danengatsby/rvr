export const IASI_CENTER = {
  lat: 47.1585,
  lng: 27.6014,
};

export const IASI_MAP_BOUNDS = {
  latMin: 47.1085,
  latMax: 47.2085,
  lngMin: 27.5014,
  lngMax: 27.7014,
};

const SURFACE_PADDING = 12;
const SURFACE_SPAN = 76;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const scalePosition = (value: number, min: number, max: number) =>
  SURFACE_PADDING + ((clamp(value, min, max) - min) / (max - min)) * SURFACE_SPAN;

export const projectCoordinatesToMapSurface = (lat: number, lng: number) => ({
  lat: 100 - scalePosition(lat, IASI_MAP_BOUNDS.latMin, IASI_MAP_BOUNDS.latMax),
  lng: scalePosition(lng, IASI_MAP_BOUNDS.lngMin, IASI_MAP_BOUNDS.lngMax),
});

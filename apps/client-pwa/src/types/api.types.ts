export type PublicMapConfig = {
  center: {
    lat: number;
    lng: number;
  };
  zoom: number;
  bounds: {
    latMin: number;
    latMax: number;
    lngMin: number;
    lngMax: number;
  };
  label: string;
};

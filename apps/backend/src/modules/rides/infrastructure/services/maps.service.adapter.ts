import type { MapServicePort } from '@/modules/rides/domain/ports';
import { mapsService } from '@/services/maps.service';

export const mapServiceAdapter: MapServicePort = {
  geocodeAddress: (address) => mapsService.geocodeAddress(address),
  estimateRoute: (origin, destination) => mapsService.estimateRoute(origin, destination),
};

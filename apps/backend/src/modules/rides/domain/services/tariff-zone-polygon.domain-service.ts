import type { LatLng } from '@/modules/rides/domain/ports';

export const isPointInsidePolygon = (point: LatLng, polygon: Array<LatLng>) => {
  if (polygon.length < 3) {
    return false;
  }

  let isInside = false;

  for (let currentIndex = 0, previousIndex = polygon.length - 1; currentIndex < polygon.length; previousIndex = currentIndex++) {
    const currentVertex = polygon[currentIndex];
    const previousVertex = polygon[previousIndex];
    const intersects =
      currentVertex.lng > point.lng !== previousVertex.lng > point.lng &&
      point.lat <
        ((previousVertex.lat - currentVertex.lat) * (point.lng - currentVertex.lng)) /
          (previousVertex.lng - currentVertex.lng) +
          currentVertex.lat;

    if (intersects) {
      isInside = !isInside;
    }
  }

  return isInside;
};

import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/queryKeys';
import type { Vehicle } from '@/types/vehicle.types';

export const syncVehicleInListCache = (queryClient: QueryClient, vehicle: Vehicle) => {
  queryClient.setQueryData<Vehicle[]>(queryKeys.vehicles.list(), (currentVehicles) => {
    const existingVehicles = currentVehicles ?? [];
    const hasExistingVehicle = existingVehicles.some((currentVehicle) => currentVehicle.id === vehicle.id);

    if (!hasExistingVehicle) {
      return [vehicle, ...existingVehicles];
    }

    return existingVehicles.map((currentVehicle) => (currentVehicle.id === vehicle.id ? vehicle : currentVehicle));
  });
};

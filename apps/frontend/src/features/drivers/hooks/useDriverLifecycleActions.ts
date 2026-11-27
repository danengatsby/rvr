import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Driver } from '@/types/driver.types';
import { getRoleFeatureLockedMessage } from '@/utils/accessCopy';
import { getErrorMessage } from '@/utils/errors';

type DriverLifecycleAction = 'activate' | 'deactivate' | 'archive';

type UseDriverLifecycleActionsOptions = {
  onDriverUpdated?: (driver: Driver) => void;
};

const getLifecycleErrorMessage = (action: DriverLifecycleAction, error: unknown) => {
  switch (action) {
    case 'activate':
      return getErrorMessage(error, 'Nu am putut activa șoferul selectat.');
    case 'deactivate':
      return getErrorMessage(error, 'Nu am putut dezactiva șoferul selectat.');
    case 'archive':
      return getErrorMessage(error, 'Nu am putut arhiva șoferul selectat.');
    default:
      return 'A apărut o eroare la actualizarea statusului șoferului.';
  }
};

export const useDriverLifecycleActions = ({ onDriverUpdated }: UseDriverLifecycleActionsOptions = {}) => {
  const { canManageDriverLifecycle } = useSessionAccess();
  const queryClient = useQueryClient();
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const refreshDriverQueries = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all }),
    ]);

  const handleSuccess = (driver: Driver) => {
    setPermissionError(null);
    onDriverUpdated?.(driver);
    void refreshDriverQueries();
  };

  const activateMutation = useMutation({
    mutationFn: (driverId: string) => apiService.activateDriver(driverId),
    onSuccess: handleSuccess,
  });

  const deactivateMutation = useMutation({
    mutationFn: (driverId: string) => apiService.deactivateDriver(driverId),
    onSuccess: handleSuccess,
  });

  const archiveMutation = useMutation({
    mutationFn: (driverId: string) => apiService.archiveDriver(driverId),
    onSuccess: handleSuccess,
  });

  const guardLifecycleAction = async (action: () => Promise<Driver>) => {
    if (!canManageDriverLifecycle) {
      const nextError = getRoleFeatureLockedMessage('driverLifecycle');
      setPermissionError(nextError);
      throw new Error(nextError);
    }

    setPermissionError(null);
    return action();
  };

  return {
    activateDriver: (driverId: string) => guardLifecycleAction(() => activateMutation.mutateAsync(driverId)),
    deactivateDriver: (driverId: string) => guardLifecycleAction(() => deactivateMutation.mutateAsync(driverId)),
    archiveDriver: (driverId: string) => guardLifecycleAction(() => archiveMutation.mutateAsync(driverId)),
    isActivating: activateMutation.isPending,
    isDeactivating: deactivateMutation.isPending,
    isArchiving: archiveMutation.isPending,
    errorMessage: permissionError
      ?? (activateMutation.isError
        ? getLifecycleErrorMessage('activate', activateMutation.error)
        : deactivateMutation.isError
          ? getLifecycleErrorMessage('deactivate', deactivateMutation.error)
          : archiveMutation.isError
            ? getLifecycleErrorMessage('archive', archiveMutation.error)
            : null),
  };
};

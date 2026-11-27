import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DriverFormValues } from '@/features/drivers/DriverForm';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import { mapDriverFormValuesToOnboardingCreateInput } from '@/types/driver-contracts';
import type { Driver } from '@/types/driver.types';

export type DriversTab = 'all-drivers' | 'pending-review';

const canResumeOnboardingForDriver = (driver?: Driver | null) =>
  Boolean(driver?.onboardingStatus && driver.onboardingStatus !== 'APPROVED');

const syncDriverInListCache = (
  queryClient: ReturnType<typeof useQueryClient>,
  driver: Driver
) => {
  queryClient.setQueryData<Driver[]>(queryKeys.drivers.list(), (currentDrivers) => {
    const existingDrivers = currentDrivers ?? [];
    const hasExistingDriver = existingDrivers.some((currentDriver) => currentDriver.id === driver.id);

    if (!hasExistingDriver) {
      return [driver, ...existingDrivers];
    }

    return existingDrivers.map((currentDriver) => (currentDriver.id === driver.id ? driver : currentDriver));
  });
};

export const useDriversPageState = () => {
  const { canReviewDrivers } = useSessionAccess();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<DriversTab>('all-drivers');
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [onboardingTargetDriverId, setOnboardingTargetDriverId] = useState<string | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [isCreatingNewDriver, setIsCreatingNewDriver] = useState(false);

  const driversQuery = useQuery({
    queryKey: queryKeys.drivers.list(),
    queryFn: () => apiService.getDrivers(),
  });

  const pendingReviewQuery = useQuery({
    queryKey: queryKeys.drivers.pendingReview(),
    queryFn: () => apiService.getPendingReviewDrivers(),
    enabled: activeTab === 'pending-review' && canReviewDrivers,
  });

  const activeDriver = isCreatingNewDriver ? null : (selectedDriver ?? driversQuery.data?.[0] ?? null);
  const canResumeOnboarding = canResumeOnboardingForDriver(activeDriver);

  const driverUpdateMutation = useMutation({
    mutationFn: ({ driverId, payload }: { driverId: string; payload: DriverFormValues }) =>
      apiService.updateDriver(driverId, payload),
    onSuccess: (updatedDriver) => {
      syncDriverInListCache(queryClient, updatedDriver);
      setSelectedDriver(updatedDriver);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
      ]);
    },
  });

  const createDriverMutation = useMutation({
    mutationFn: (payload: DriverFormValues) =>
      apiService.createDriverOnboarding(mapDriverFormValuesToOnboardingCreateInput(payload)),
    onSuccess: (newDriver) => {
      syncDriverInListCache(queryClient, newDriver);
      setSelectedDriver(newDriver);
      setIsCreatingNewDriver(false);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all }),
      ]);
    },
  });

  const handleDriverSubmit = async (payload: DriverFormValues) => {
    if (isCreatingNewDriver) {
      const newDriver = await createDriverMutation.mutateAsync(payload);
      return `Șoferul ${newDriver.fullName} a fost creat cu succes.`;
    }

    const driverToUpdate = selectedDriver ?? activeDriver;

    if (!driverToUpdate) {
      throw new Error('Selectează un șofer existent pentru a-l actualiza.');
    }

    const updatedDriver = await driverUpdateMutation.mutateAsync({
      driverId: driverToUpdate.id,
      payload,
    });

    return `Profilul șoferului ${updatedDriver.fullName} a fost actualizat.`;
  };

  const handleSelectDriver = (driver: Driver) => {
    setSelectedDriver(driver);
    setIsCreatingNewDriver(false);
  };

  const handleNewDriver = () => {
    setSelectedDriver(null);
    setIsCreatingNewDriver(true);
  };

  const handleCancelNewDriver = () => {
    setIsCreatingNewDriver(false);
  };

  const openOnboardingModal = (driverId: string | null = activeDriver?.id ?? null) => {
    setOnboardingTargetDriverId(driverId);
    setIsOnboardingModalOpen(true);
  };

  const closeOnboardingModal = () => {
    setIsOnboardingModalOpen(false);
    setOnboardingTargetDriverId(null);
  };

  return {
    activeDriver,
    activeTab,
    canReviewDrivers,
    canResumeOnboarding,
    closeOnboardingModal,
    driversQuery,
    handleCancelNewDriver,
    handleDriverSubmit,
    handleNewDriver,
    handleSelectDriver,
    isCreatingNewDriver,
    isOnboardingModalOpen,
    onboardingTargetDriverId,
    openOnboardingModal,
    pendingReviewQuery,
    selectedDriver,
    setActiveTab,
    setSelectedDriver,
  };
};

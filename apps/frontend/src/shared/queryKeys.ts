import type { ActiveRideFilters, RideListFilters } from '@/types/api.types';
import type { SuperAdminSubscriptionPreviewInput } from '@taxi/shared';

export const queryKeys = {
  drivers: {
    all: ['drivers'] as const,
    list: () => [...queryKeys.drivers.all, 'list'] as const,
    pendingReview: () => [...queryKeys.drivers.all, 'pending-review'] as const,
    available: () => [...queryKeys.drivers.all, 'available'] as const,
    onboardingStatus: (driverId: string) => [...queryKeys.drivers.all, 'onboarding-status', driverId] as const,
    ratingSummary: (driverId: string) => [...queryKeys.drivers.all, 'rating-summary', driverId] as const,
    ratings: (driverId: string) => [...queryKeys.drivers.all, 'ratings', driverId] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    summary: () => [...queryKeys.dashboard.all, 'summary'] as const,
  },
  vehicles: {
    all: ['vehicles'] as const,
    list: () => [...queryKeys.vehicles.all, 'list'] as const,
    onboardingAvailable: () => [...queryKeys.vehicles.all, 'onboarding-available'] as const,
  },
  rides: {
    all: ['rides'] as const,
    listRoot: () => [...queryKeys.rides.all, 'list'] as const,
    list: (filters: RideListFilters = {}) => [...queryKeys.rides.listRoot(), filters] as const,
    activeRoot: () => [...queryKeys.rides.all, 'active'] as const,
    active: (filters: ActiveRideFilters = {}) => [...queryKeys.rides.activeRoot(), filters] as const,
    history: (rideId: string) => [...queryKeys.rides.all, 'history', rideId] as const,
    payment: (rideId: string) => [...queryKeys.rides.all, 'payment', rideId] as const,
  },
  dispatch: {
    all: ['dispatch'] as const,
    overview: () => [...queryKeys.dispatch.all, 'overview'] as const,
    drivers: () => [...queryKeys.dispatch.all, 'drivers'] as const,
  },
  tenant: {
    all: ['tenant'] as const,
    settings: () => [...queryKeys.tenant.all, 'settings'] as const,
    branding: () => [...queryKeys.tenant.all, 'branding'] as const,
  },
  superAdmin: {
    all: ['super-admin'] as const,
    commercialOverview: () => [...queryKeys.superAdmin.all, 'commercial-overview'] as const,
    commercialProfile: (organizationId: string) =>
      [...queryKeys.superAdmin.all, 'commercial-profile', organizationId] as const,
    subscriptionPreview: (organizationId: string, payload: SuperAdminSubscriptionPreviewInput) =>
      [...queryKeys.superAdmin.all, 'subscription-preview', organizationId, payload] as const,
  },
} as const;

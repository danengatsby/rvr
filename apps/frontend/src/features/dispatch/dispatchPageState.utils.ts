import type {
  DispatchRideListFilter,
  DispatchRideStatusFilter,
  DispatchRideWaitFilter,
} from './dispatchOverviewUi';
import { DISPATCH_ALL_DRIVERS_FILTER, DISPATCH_ALL_ZONES_FILTER } from './dispatchOverviewUi';

type DispatchSearchParamsUpdates = {
  rideFilter?: DispatchRideListFilter | undefined;
  rideStatus?: DispatchRideStatusFilter | undefined;
  rideWait?: DispatchRideWaitFilter | undefined;
  driverId?: string | undefined;
  zone?: string | undefined;
  search?: string | undefined;
  rideId?: string | undefined;
  historyRideId?: string | undefined;
};

const normalizeTextParam = (value?: string) => {
  const normalizedValue = value?.trim();

  return normalizedValue ? normalizedValue : undefined;
};

const normalizeIdParam = (value?: string) => normalizeTextParam(value);

export const getUpdatedDispatchSearchParams = (
  currentParams: URLSearchParams,
  updates: DispatchSearchParamsUpdates
) => {
  const nextParams = new URLSearchParams(currentParams);

  if ('rideFilter' in updates) {
    if (!updates.rideFilter || updates.rideFilter === 'all') {
      nextParams.delete('rideFilter');
    } else {
      nextParams.set('rideFilter', updates.rideFilter);
    }
  }

  if ('rideStatus' in updates) {
    if (!updates.rideStatus || updates.rideStatus === 'all') {
      nextParams.delete('rideStatus');
    } else {
      nextParams.set('rideStatus', updates.rideStatus);
    }
  }

  if ('rideWait' in updates) {
    if (!updates.rideWait || updates.rideWait === 'all') {
      nextParams.delete('rideWait');
    } else {
      nextParams.set('rideWait', updates.rideWait);
    }
  }

  if ('driverId' in updates) {
    const driverId = normalizeTextParam(updates.driverId);

    if (!driverId || driverId === DISPATCH_ALL_DRIVERS_FILTER) {
      nextParams.delete('driverId');
    } else {
      nextParams.set('driverId', driverId);
    }
  }

  if ('zone' in updates) {
    const zone = normalizeTextParam(updates.zone);

    if (!zone || zone === DISPATCH_ALL_ZONES_FILTER) {
      nextParams.delete('zone');
    } else {
      nextParams.set('zone', zone);
    }
  }

  if ('search' in updates) {
    const search = normalizeTextParam(updates.search);

    if (!search) {
      nextParams.delete('search');
    } else {
      nextParams.set('search', search);
    }
  }

  if ('rideId' in updates) {
    const rideId = normalizeIdParam(updates.rideId);

    if (!rideId) {
      nextParams.delete('rideId');
    } else {
      nextParams.set('rideId', rideId);
    }
  }

  if ('historyRideId' in updates) {
    const historyRideId = normalizeIdParam(updates.historyRideId);

    if (!historyRideId) {
      nextParams.delete('historyRideId');
    } else {
      nextParams.set('historyRideId', historyRideId);
    }
  }

  return nextParams;
};

export const getNextDispatchSelectedRideId = (rideIds: string[], selectedRideId?: string) => {
  if (!rideIds.length) {
    return undefined;
  }

  if (selectedRideId && rideIds.includes(selectedRideId)) {
    return selectedRideId;
  }

  return rideIds[0];
};

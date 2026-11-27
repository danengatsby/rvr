import { describe, expect, it } from 'vitest';
import {
  getNextDispatchSelectedRideId,
  getUpdatedDispatchSearchParams,
} from '@/features/dispatch/dispatchPageState.utils';
import {
  DISPATCH_ALL_DRIVERS_FILTER,
  DISPATCH_ALL_ZONES_FILTER,
  DISPATCH_UNASSIGNED_DRIVER_FILTER,
  DISPATCH_UNZONED_FILTER,
  matchesDispatchRideDriverFilter,
  matchesDispatchRideSearch,
  matchesDispatchRideStatusFilter,
  matchesDispatchRideWaitFilter,
  matchesDispatchRideZoneFilter,
  parseDispatchRideDriverFilter,
  parseDispatchRideSearch,
  parseDispatchRideStatusFilter,
  parseDispatchRideWaitFilter,
  parseDispatchRideZoneFilter,
} from '@/features/dispatch/dispatchOverviewUi';

describe('dispatch page state utils', () => {
  describe('getUpdatedDispatchSearchParams', () => {
    it('preserves unrelated params while updating the dispatch filter', () => {
      const currentParams = new URLSearchParams('tab=live&rideFilter=attempted');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        rideFilter: 'reassigned',
      });

      expect(currentParams.toString()).toBe('tab=live&rideFilter=attempted');
      expect(nextParams.get('tab')).toBe('live');
      expect(nextParams.get('rideFilter')).toBe('reassigned');
    });

    it('removes the dispatch filter from the URL when the default filter is selected', () => {
      const currentParams = new URLSearchParams('tab=live&rideFilter=attempted');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        rideFilter: 'all',
      });

      expect(nextParams.get('tab')).toBe('live');
      expect(nextParams.has('rideFilter')).toBe(false);
    });

    it('sets and removes the status filter independently from the rationale filter', () => {
      const currentParams = new URLSearchParams('rideFilter=attempted&tab=live');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        rideStatus: 'DRIVER_ON_WAY',
      });

      expect(nextParams.get('rideFilter')).toBe('attempted');
      expect(nextParams.get('rideStatus')).toBe('DRIVER_ON_WAY');

      const resetParams = getUpdatedDispatchSearchParams(nextParams, {
        rideStatus: 'all',
      });

      expect(resetParams.get('rideFilter')).toBe('attempted');
      expect(resetParams.has('rideStatus')).toBe(false);
    });

    it('sets and removes the wait filter independently from the other dispatch filters', () => {
      const currentParams = new URLSearchParams('rideFilter=attempted&rideStatus=PENDING');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        rideWait: 'over_10m',
      });

      expect(nextParams.get('rideFilter')).toBe('attempted');
      expect(nextParams.get('rideStatus')).toBe('PENDING');
      expect(nextParams.get('rideWait')).toBe('over_10m');

      const resetParams = getUpdatedDispatchSearchParams(nextParams, {
        rideWait: 'all',
      });

      expect(resetParams.has('rideWait')).toBe(false);
      expect(resetParams.get('rideStatus')).toBe('PENDING');
    });

    it('sets and removes the driver filter independently from the other dispatch filters', () => {
      const currentParams = new URLSearchParams('rideFilter=attempted&rideWait=over_5m');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        driverId: 'driver-42',
      });

      expect(nextParams.get('rideFilter')).toBe('attempted');
      expect(nextParams.get('rideWait')).toBe('over_5m');
      expect(nextParams.get('driverId')).toBe('driver-42');

      const resetParams = getUpdatedDispatchSearchParams(nextParams, {
        driverId: DISPATCH_ALL_DRIVERS_FILTER,
      });

      expect(resetParams.has('driverId')).toBe(false);
      expect(resetParams.get('rideWait')).toBe('over_5m');
    });

    it('sets and removes the zone and search filters independently from the other dispatch filters', () => {
      const currentParams = new URLSearchParams('rideFilter=attempted&rideWait=over_5m');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        zone: 'Centru',
        search: ' Palat 8 ',
      });

      expect(nextParams.get('rideFilter')).toBe('attempted');
      expect(nextParams.get('rideWait')).toBe('over_5m');
      expect(nextParams.get('zone')).toBe('Centru');
      expect(nextParams.get('search')).toBe('Palat 8');

      const resetParams = getUpdatedDispatchSearchParams(nextParams, {
        zone: DISPATCH_ALL_ZONES_FILTER,
        search: '   ',
      });

      expect(resetParams.has('zone')).toBe(false);
      expect(resetParams.has('search')).toBe(false);
      expect(resetParams.get('rideWait')).toBe('over_5m');
    });

    it('sets and trims ride-specific params independently', () => {
      const currentParams = new URLSearchParams('rideId=ride-old');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        rideId: '  ride-new  ',
        historyRideId: '  history-1  ',
      });

      expect(nextParams.get('rideId')).toBe('ride-new');
      expect(nextParams.get('historyRideId')).toBe('history-1');
    });

    it('removes ride-specific params when they become empty', () => {
      const currentParams = new URLSearchParams('rideId=ride-1&historyRideId=history-1&tab=live');

      const nextParams = getUpdatedDispatchSearchParams(currentParams, {
        rideId: '   ',
        historyRideId: undefined,
      });

      expect(nextParams.get('tab')).toBe('live');
      expect(nextParams.has('rideId')).toBe(false);
      expect(nextParams.has('historyRideId')).toBe(false);
    });
  });

  describe('getNextDispatchSelectedRideId', () => {
    it('keeps the current selection when it remains visible after filtering', () => {
      expect(getNextDispatchSelectedRideId(['ride-1', 'ride-2'], 'ride-2')).toBe('ride-2');
    });

    it('falls back to the first visible ride when the current selection disappears', () => {
      expect(getNextDispatchSelectedRideId(['ride-3', 'ride-4'], 'ride-1')).toBe('ride-3');
    });

    it('returns the first visible ride when no selection exists yet', () => {
      expect(getNextDispatchSelectedRideId(['ride-5', 'ride-6'])).toBe('ride-5');
    });

    it('clears the selection when no rides remain visible', () => {
      expect(getNextDispatchSelectedRideId([], 'ride-7')).toBeUndefined();
    });
  });

  describe('ride status filter helpers', () => {
    it('parses only known status filters and falls back to all', () => {
      expect(parseDispatchRideStatusFilter('ASSIGNED')).toBe('ASSIGNED');
      expect(parseDispatchRideStatusFilter('UNKNOWN')).toBe('all');
      expect(parseDispatchRideStatusFilter(null)).toBe('all');
    });

    it('matches ride statuses against the selected dispatch status filter', () => {
      expect(matchesDispatchRideStatusFilter('PENDING', 'all')).toBe(true);
      expect(matchesDispatchRideStatusFilter('PENDING', 'PENDING')).toBe(true);
      expect(matchesDispatchRideStatusFilter('ASSIGNED', 'PENDING')).toBe(false);
    });
  });

  describe('driver filter helpers', () => {
    it('parses the driver filter and falls back to all', () => {
      expect(parseDispatchRideDriverFilter('driver-1')).toBe('driver-1');
      expect(parseDispatchRideDriverFilter('   ')).toBe(DISPATCH_ALL_DRIVERS_FILTER);
      expect(parseDispatchRideDriverFilter(undefined)).toBe(DISPATCH_ALL_DRIVERS_FILTER);
    });

    it('matches assigned and unassigned rides against the selected driver filter', () => {
      expect(matchesDispatchRideDriverFilter('driver-1', DISPATCH_ALL_DRIVERS_FILTER)).toBe(true);
      expect(matchesDispatchRideDriverFilter('driver-1', 'driver-1')).toBe(true);
      expect(matchesDispatchRideDriverFilter('driver-2', 'driver-1')).toBe(false);
      expect(matchesDispatchRideDriverFilter(undefined, DISPATCH_UNASSIGNED_DRIVER_FILTER)).toBe(true);
      expect(matchesDispatchRideDriverFilter('driver-1', DISPATCH_UNASSIGNED_DRIVER_FILTER)).toBe(false);
    });
  });

  describe('zone and search filter helpers', () => {
    it('parses the zone filter and falls back to all', () => {
      expect(parseDispatchRideZoneFilter('Centru')).toBe('Centru');
      expect(parseDispatchRideZoneFilter('   ')).toBe(DISPATCH_ALL_ZONES_FILTER);
      expect(parseDispatchRideZoneFilter(undefined)).toBe(DISPATCH_ALL_ZONES_FILTER);
    });

    it('matches rides against explicit and missing zone filters', () => {
      expect(matchesDispatchRideZoneFilter({ zoneName: 'Centru' }, DISPATCH_ALL_ZONES_FILTER)).toBe(true);
      expect(matchesDispatchRideZoneFilter({ zoneName: 'Centru' }, 'Centru')).toBe(true);
      expect(matchesDispatchRideZoneFilter({ zoneName: 'Nord' }, 'Centru')).toBe(false);
      expect(matchesDispatchRideZoneFilter({ zoneName: undefined, zone: undefined }, DISPATCH_UNZONED_FILTER)).toBe(true);
      expect(matchesDispatchRideZoneFilter({ zoneName: 'Centru' }, DISPATCH_UNZONED_FILTER)).toBe(false);
    });

    it('parses and matches the quick search against address and visible short ride id', () => {
      expect(parseDispatchRideSearch('  Palat 8  ')).toBe('Palat 8');
      expect(parseDispatchRideSearch(undefined)).toBe('');

      const ride = {
        id: 'ride-123abc',
        pickupAddress: 'Str. Palat 8, Iași',
        dropoffAddress: 'Bd. Independenței 10, Iași',
      };

      expect(matchesDispatchRideSearch(ride, 'palat')).toBe(true);
      expect(matchesDispatchRideSearch(ride, '123ABC')).toBe(true);
      expect(matchesDispatchRideSearch(ride, 'copou')).toBe(false);
    });
  });

  describe('ride wait filter helpers', () => {
    it('parses only known SLA wait filters and falls back to all', () => {
      expect(parseDispatchRideWaitFilter('over_5m')).toBe('over_5m');
      expect(parseDispatchRideWaitFilter('invalid')).toBe('all');
      expect(parseDispatchRideWaitFilter(undefined)).toBe('all');
    });

    it('matches only rides still waiting for pickup against the SLA wait filters', () => {
      const now = new Date('2026-03-24T15:00:00.000Z').getTime();

      expect(matchesDispatchRideWaitFilter('PENDING', '2026-03-24T14:54:00.000Z', 'over_5m', now)).toBe(true);
      expect(matchesDispatchRideWaitFilter('PENDING', '2026-03-24T14:57:00.000Z', 'over_5m', now)).toBe(false);
      expect(matchesDispatchRideWaitFilter('ASSIGNED', '2026-03-24T14:49:00.000Z', 'over_10m', now)).toBe(true);
      expect(matchesDispatchRideWaitFilter('IN_PROGRESS', '2026-03-24T14:40:00.000Z', 'over_10m', now)).toBe(false);
    });
  });
});

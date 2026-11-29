import type { DispatchRideAssignmentRationale } from '@taxi/shared';
import type { Driver } from '@/types/driver.types';
import type { Ride, RideAssignmentSource } from '@/types/ride.types';

const BUSY_DRIVER_STATUSES = new Set<Driver['status']>(['PENDING_RESPONSE', 'DRIVER_ON_WAY', 'IN_CURSA']);

export const dispatchDateTimeFormatter = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'short',
  timeStyle: 'short',
});

const timeFormatter = new Intl.DateTimeFormat('ro-RO', {
  hour: '2-digit',
  minute: '2-digit',
});

export const rideStatusLabels: Record<Ride['status'], string> = {
  PENDING: 'În așteptare',
  ASSIGNED: 'Asignată',
  DRIVER_ON_WAY: 'Șofer în drum',
  IN_PROGRESS: 'În cursă',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
};

/** Like rideStatusLabels, but tells dispatchers when the driver is already waiting at pickup. */
export const getRideStatusLabel = (ride: Pick<Ride, 'status' | 'arrivedAt'>) =>
  ride.status === 'DRIVER_ON_WAY' && ride.arrivedAt
    ? `Șofer sosit · ${timeFormatter.format(new Date(ride.arrivedAt))}`
    : rideStatusLabels[ride.status];

export const driverStatusLabels: Record<Driver['status'], string> = {
  DISPONIBIL: 'Disponibil',
  PENDING_RESPONSE: 'Așteaptă răspuns',
  DRIVER_ON_WAY: 'În drum',
  IN_CURSA: 'În cursă',
  OFFLINE: 'Offline',
  SUSPENDAT: 'Suspendat',
};

export const rideAssignmentSourceLabels: Record<RideAssignmentSource, string> = {
  CREATE_RIDE: 'Asignare la creare',
  MANUAL_ASSIGN: 'Asignare manuală',
  MANUAL_REASSIGN: 'Reasignare manuală',
  AUTO_PENDING_QUEUE: 'Auto-assignment din queue',
  AUTO_REASSIGN_AFTER_DRIVER_DECLINE: 'Auto-reasignare după refuz',
};

type DispatchAssignmentListSummaryTone = 'amber' | 'blue' | 'teal';
export type DispatchRideListFilter = 'all' | 'attempted' | 'reassigned';
export const dispatchRideListFilters = ['all', 'attempted', 'reassigned'] as const;
export type DispatchRideStatusFilter = 'all' | 'PENDING' | 'ASSIGNED' | 'DRIVER_ON_WAY' | 'IN_PROGRESS';
export const dispatchRideStatusFilters = ['all', 'PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'] as const;
export type DispatchRideWaitFilter = 'all' | 'over_5m' | 'over_10m';
export const dispatchRideWaitFilters = ['all', 'over_5m', 'over_10m'] as const;
export const DISPATCH_ALL_DRIVERS_FILTER = 'all';
export const DISPATCH_UNASSIGNED_DRIVER_FILTER = 'unassigned';
export const DISPATCH_ALL_ZONES_FILTER = 'all';
export const DISPATCH_UNZONED_FILTER = 'no_zone';
const WAITING_RIDE_STATUSES = new Set<Ride['status']>(['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY']);

export type DispatchAssignmentListSummary = {
  tag: string;
  title: string;
  detail: string;
  tone: DispatchAssignmentListSummaryTone;
};

export const dispatchRideListFilterLabels: Record<DispatchRideListFilter, string> = {
  all: 'Toate',
  attempted: 'Assignment încercat',
  reassigned: 'Reasignate',
};

export const dispatchRideStatusFilterLabels: Record<DispatchRideStatusFilter, string> = {
  all: 'Toate statusurile',
  PENDING: 'În așteptare',
  ASSIGNED: 'Asignate',
  DRIVER_ON_WAY: 'Șofer în drum',
  IN_PROGRESS: 'În cursă',
};

export const dispatchRideWaitFilterLabels: Record<DispatchRideWaitFilter, string> = {
  all: 'Toate pragurile',
  over_5m: '> 5 min',
  over_10m: '> 10 min',
};

export const parseDispatchRideListFilter = (value?: string | null): DispatchRideListFilter =>
  dispatchRideListFilters.find((filter) => filter === value) ?? 'all';

export const parseDispatchRideStatusFilter = (value?: string | null): DispatchRideStatusFilter =>
  dispatchRideStatusFilters.find((filter) => filter === value) ?? 'all';

export const parseDispatchRideWaitFilter = (value?: string | null): DispatchRideWaitFilter =>
  dispatchRideWaitFilters.find((filter) => filter === value) ?? 'all';

export const parseDispatchIdParam = (value?: string | null) => {
  const normalizedValue = value?.trim();

  return normalizedValue ? normalizedValue : undefined;
};

export const parseDispatchRideDriverFilter = (value?: string | null) =>
  parseDispatchIdParam(value) ?? DISPATCH_ALL_DRIVERS_FILTER;

export const parseDispatchRideZoneFilter = (value?: string | null) =>
  parseDispatchIdParam(value) ?? DISPATCH_ALL_ZONES_FILTER;

export const parseDispatchRideSearch = (value?: string | null) => value?.trim() ?? '';

const formatDispatchShortId = (value?: string) => (value ? value.slice(-6).toUpperCase() : '—');

const normalizeDispatchFilterText = (value?: string | null) => value?.trim().toLowerCase() ?? '';

const getAssignmentSummaryTone = (source: RideAssignmentSource): DispatchAssignmentListSummaryTone => {
  if (source === 'AUTO_PENDING_QUEUE' || source === 'AUTO_REASSIGN_AFTER_DRIVER_DECLINE') {
    return 'teal';
  }

  if (source === 'MANUAL_ASSIGN' || source === 'MANUAL_REASSIGN') {
    return 'blue';
  }

  return 'amber';
};

export const getRideAssignmentListSummary = (
  rationale?: DispatchRideAssignmentRationale
): DispatchAssignmentListSummary | null => {
  if (rationale?.latestReassignment) {
    const { latestReassignment } = rationale;

    return {
      tag: 'Reasignată',
      title: rideAssignmentSourceLabels[latestReassignment.source],
      detail:
        latestReassignment.reason ??
        `${formatDispatchShortId(latestReassignment.previousDriverId)} → ${formatDispatchShortId(
          latestReassignment.newDriverId
        )}${latestReassignment.score ? ` · scor ${latestReassignment.score.total.toFixed(1)}` : ''}`,
      tone: getAssignmentSummaryTone(latestReassignment.source),
    };
  }

  if (rationale?.latestAssignmentRequested) {
    const { latestAssignmentRequested } = rationale;

    return {
      tag: 'Încercată',
      title: rideAssignmentSourceLabels[latestAssignmentRequested.source],
      detail:
        latestAssignmentRequested.reason ??
        `Țintă ${formatDispatchShortId(latestAssignmentRequested.driverId)}${
          latestAssignmentRequested.score ? ` · scor ${latestAssignmentRequested.score.total.toFixed(1)}` : ''
        }`,
      tone: getAssignmentSummaryTone(latestAssignmentRequested.source),
    };
  }

  return null;
};

export const matchesDispatchRideListFilter = (
  rationale: DispatchRideAssignmentRationale | undefined,
  filter: DispatchRideListFilter
) => {
  if (filter === 'all') {
    return true;
  }

  if (filter === 'attempted') {
    return Boolean(rationale?.latestAssignmentRequested);
  }

  return Boolean(rationale?.latestReassignment);
};

export const matchesDispatchRideStatusFilter = (status: Ride['status'], filter: DispatchRideStatusFilter) => {
  if (filter === 'all') {
    return true;
  }

  return status === filter;
};

export const getElapsedMinutes = (timestamp: string, now = Date.now()) => {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 0;
  }

  return Math.max(0, Math.floor((now - date.getTime()) / 60_000));
};

export const matchesDispatchRideWaitFilter = (
  status: Ride['status'],
  createdAt: string,
  filter: DispatchRideWaitFilter,
  now = Date.now()
) => {
  if (filter === 'all') {
    return true;
  }

  if (!WAITING_RIDE_STATUSES.has(status)) {
    return false;
  }

  const elapsedMinutes = getElapsedMinutes(createdAt, now);

  if (filter === 'over_10m') {
    return elapsedMinutes >= 10;
  }

  return elapsedMinutes >= 5;
};

export const matchesDispatchRideDriverFilter = (driverId: string | undefined, filter: string) => {
  if (filter === DISPATCH_ALL_DRIVERS_FILTER) {
    return true;
  }

  if (filter === DISPATCH_UNASSIGNED_DRIVER_FILTER) {
    return !driverId;
  }

  return driverId === filter;
};

export const getDispatchRideZoneLabel = (ride: Pick<Ride, 'zone' | 'zoneName'>) => {
  const zoneLabel = ride.zoneName?.trim() || ride.zone?.trim();

  return zoneLabel || undefined;
};

export const matchesDispatchRideZoneFilter = (ride: Pick<Ride, 'zone' | 'zoneName'>, filter: string) => {
  if (filter === DISPATCH_ALL_ZONES_FILTER) {
    return true;
  }

  const rideZoneLabel = getDispatchRideZoneLabel(ride);

  if (filter === DISPATCH_UNZONED_FILTER) {
    return !rideZoneLabel;
  }

  return normalizeDispatchFilterText(rideZoneLabel) === normalizeDispatchFilterText(filter);
};

export const matchesDispatchRideSearch = (
  ride: Pick<Ride, 'id' | 'pickupAddress' | 'dropoffAddress'>,
  search: string
) => {
  const normalizedSearch = normalizeDispatchFilterText(search);

  if (!normalizedSearch) {
    return true;
  }

  return [ride.id, ride.id.slice(-6), ride.pickupAddress, ride.dropoffAddress].some((value) =>
    normalizeDispatchFilterText(value).includes(normalizedSearch)
  );
};

export const formatLastSeen = (timestamp?: string) => {
  if (!timestamp) {
    return 'Fără heartbeat recent';
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'Fără heartbeat recent';
  }

  return `Ultima activitate ${timeFormatter.format(date)}`;
};

export const countBusyDrivers = (drivers: Driver[]) =>
  drivers.filter((driver) => BUSY_DRIVER_STATUSES.has(driver.status)).length;

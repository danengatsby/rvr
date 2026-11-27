import type { DispatchDemandHotspot, DispatchOverview, DriverRecord, RideRecord } from '@/types/models.types';
import type { DispatchOverviewReadRepositoryPort } from '@/modules/dispatch/domain/ports';

const BUSY_DRIVER_STATUSES = new Set<DriverRecord['status']>(['PENDING_RESPONSE', 'DRIVER_ON_WAY', 'IN_CURSA']);

const toElapsedMinutes = (timestamp?: string) => {
  if (!timestamp) {
    return 0;
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 0;
  }

  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
};

const isCorporateRide = (ride: Pick<RideRecord, 'corporateAccountId'>) => Boolean(ride.corporateAccountId);

const sortPendingRides = (rides: RideRecord[]) =>
  [...rides].sort((leftRide, rightRide) => {
    if (isCorporateRide(leftRide) !== isCorporateRide(rightRide)) {
      return Number(isCorporateRide(rightRide)) - Number(isCorporateRide(leftRide));
    }

    return leftRide.createdAt.localeCompare(rightRide.createdAt);
  });

const sortAvailableDrivers = (drivers: DriverRecord[]) =>
  [...drivers].sort((leftDriver, rightDriver) => {
    if (leftDriver.lastSeenAt && rightDriver.lastSeenAt) {
      return rightDriver.lastSeenAt.localeCompare(leftDriver.lastSeenAt);
    }

    if (leftDriver.lastSeenAt) {
      return -1;
    }

    if (rightDriver.lastSeenAt) {
      return 1;
    }

    return leftDriver.fullName.localeCompare(rightDriver.fullName);
  });

const getRideZoneLabel = (ride: Pick<RideRecord, 'zone' | 'zoneName'>) => ride.zoneName?.trim() || ride.zone?.trim() || 'Fără zonă';

const buildDemandHotspots = (pendingRides: RideRecord[], activeRides: RideRecord[]): DispatchDemandHotspot[] => {
  const hotspotsByZone = new Map<
    string,
    {
      zoneName: string;
      pendingRides: number;
      activeRides: number;
      corporatePendingRides: number;
      totalRides: number;
    }
  >();

  const registerRide = (ride: RideRecord, kind: 'pending' | 'active') => {
    const zoneName = getRideZoneLabel(ride);
    const existingHotspot = hotspotsByZone.get(zoneName) ?? {
      zoneName,
      pendingRides: 0,
      activeRides: 0,
      corporatePendingRides: 0,
      totalRides: 0,
    };

    if (kind === 'pending') {
      existingHotspot.pendingRides += 1;

      if (isCorporateRide(ride)) {
        existingHotspot.corporatePendingRides += 1;
      }
    } else {
      existingHotspot.activeRides += 1;
    }

    existingHotspot.totalRides += 1;
    hotspotsByZone.set(zoneName, existingHotspot);
  };

  pendingRides.forEach((ride) => registerRide(ride, 'pending'));
  activeRides.forEach((ride) => registerRide(ride, 'active'));

  return Array.from(hotspotsByZone.values())
    .map((hotspot) => ({
      ...hotspot,
      attentionScore: hotspot.pendingRides * 3 + hotspot.corporatePendingRides * 2 + hotspot.activeRides,
    }))
    .sort((leftHotspot, rightHotspot) => {
      if (rightHotspot.attentionScore !== leftHotspot.attentionScore) {
        return rightHotspot.attentionScore - leftHotspot.attentionScore;
      }

      if (rightHotspot.pendingRides !== leftHotspot.pendingRides) {
        return rightHotspot.pendingRides - leftHotspot.pendingRides;
      }

      return leftHotspot.zoneName.localeCompare(rightHotspot.zoneName, 'ro');
    })
    .slice(0, 5);
};

export const createGetDispatchOverviewQuery = (dispatchRepository: DispatchOverviewReadRepositoryPort) => ({
  async execute(): Promise<DispatchOverview> {
    const [activeRides, pendingRidesRaw, availableDriversRaw, allDrivers] = await Promise.all([
      dispatchRepository.findActiveRides(),
      dispatchRepository.findPendingRides(),
      dispatchRepository.findAvailableDrivers(),
      dispatchRepository.findAllDrivers(),
    ]);

    const pendingRides = sortPendingRides(pendingRidesRaw);
    const availableDrivers = sortAvailableDrivers(availableDriversRaw);
    const pendingRideWaitTimes = pendingRides.map((ride) => toElapsedMinutes(ride.createdAt));
    const corporatePendingRideWaitTimes = pendingRides
      .filter((ride) => isCorporateRide(ride))
      .map((ride) => toElapsedMinutes(ride.createdAt));
    const rideIds = [...new Set([...activeRides, ...pendingRides].map((ride) => ride.id))];
    const assignmentRationaleByRideId = await dispatchRepository.findAssignmentRationaleByRideIds(rideIds);
    const demandHotspots = buildDemandHotspots(pendingRides, activeRides);

    return {
      totals: {
        activeRides: activeRides.length,
        pendingRides: pendingRides.length,
        availableDrivers: availableDrivers.length,
        busyDrivers: allDrivers.filter((driver) => BUSY_DRIVER_STATUSES.has(driver.status)).length,
      },
      sla: {
        oldestPendingRideMinutes: pendingRideWaitTimes.length ? Math.max(...pendingRideWaitTimes) : 0,
        pendingOver5Minutes: pendingRideWaitTimes.filter((minutes) => minutes >= 5).length,
        pendingOver10Minutes: pendingRideWaitTimes.filter((minutes) => minutes >= 10).length,
        assignedAwaitingPickup: activeRides.filter((ride) => ride.status === 'ASSIGNED').length,
        driverEnRoute: activeRides.filter((ride) => ride.status === 'DRIVER_ON_WAY').length,
        assignedOver10Minutes: activeRides.filter((ride) => ride.status === 'ASSIGNED' && toElapsedMinutes(ride.assignedAt) >= 10).length,
        driverEnRouteOver15Minutes: activeRides.filter((ride) => ride.status === 'DRIVER_ON_WAY' && toElapsedMinutes(ride.assignedAt) >= 15).length,
        corporatePendingRides: corporatePendingRideWaitTimes.length,
        corporateOver5Minutes: corporatePendingRideWaitTimes.filter((minutes) => minutes >= 5).length,
      },
      activeRides,
      pendingRides,
      availableDrivers,
      assignmentRationaleByRideId,
      demandHotspots,
      generatedAt: new Date().toISOString(),
    };
  },
});

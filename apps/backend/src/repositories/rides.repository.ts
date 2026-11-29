import type { Prisma } from '@prisma/client';
import { prisma, type DatabaseClient } from '@/config/database';
import { mapRideRecord, rideIncludeRelations } from '@/repositories/mappers';
import type { RideCancelReason, RideStatus } from '@/types/models.types';
import type { ActiveRideFilters, RideListFilters } from '@/modules/rides/domain/ports';

const rideOrderBy = {
  createdAt: 'desc',
} satisfies Prisma.RideOrderByWithRelationInput;

const ACTIVE_RIDE_STATUSES: RideStatus[] = ['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'];
const UNASSIGNED_DRIVER_FILTER = 'unassigned';
const UNZONED_FILTER = 'no_zone';

const buildRideSearchWhere = (search?: string): Prisma.RideWhereInput[] | undefined => {
  const normalizedSearch = search?.trim();

  if (!normalizedSearch) {
    return undefined;
  }

  const containsFilter = {
    contains: normalizedSearch,
    mode: 'insensitive',
  } satisfies Prisma.StringFilter;

  return [
    {
      pickupAddress: containsFilter,
    },
    {
      dropoffAddress: containsFilter,
    },
    {
      client: {
        is: {
          name: containsFilter,
        },
      },
    },
    {
      client: {
        is: {
          phone: containsFilter,
        },
      },
    },
    {
      driver: {
        is: {
          fullName: containsFilter,
        },
      },
    },
    {
      vehicle: {
        is: {
          plateNumber: containsFilter,
        },
      },
    },
    {
      corporateAccount: {
        is: {
          name: containsFilter,
        },
      },
    },
    {
      tariffZone: {
        is: {
          name: containsFilter,
        },
      },
    },
  ];
};

const buildRideWhere = (
  filters?: RideListFilters | ActiveRideFilters,
  options?: {
    activeOnly?: boolean;
  }
): Prisma.RideWhereInput => {
  const where: Prisma.RideWhereInput = {};
  const searchFilters = buildRideSearchWhere(filters?.search);
  const activeFilters = options?.activeOnly ? (filters as ActiveRideFilters | undefined) : undefined;

  if (options?.activeOnly) {
    where.status =
      filters?.status && ACTIVE_RIDE_STATUSES.includes(filters.status)
        ? filters.status
        : {
            in: ACTIVE_RIDE_STATUSES,
          };
  } else if (filters?.status) {
    where.status = filters.status;
  }

  if (activeFilters?.driverId) {
    where.driverId = activeFilters.driverId === UNASSIGNED_DRIVER_FILTER ? null : activeFilters.driverId;
  }

  if (activeFilters?.zone) {
    where.tariffZone =
      activeFilters.zone === UNZONED_FILTER
        ? {
            is: null,
          }
        : {
            is: {
              name: {
                equals: activeFilters.zone,
                mode: 'insensitive',
              },
            },
          };
  }

  if (searchFilters) {
    where.OR = searchFilters;
  }

  return where;
};

export const ridesRepository = {
  async findMany(page = 1, pageSize = 10, filters?: RideListFilters) {
    const skip = (page - 1) * pageSize;
    const where = buildRideWhere(filters);
    const [items, total] = await Promise.all([
      prisma.ride.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: rideOrderBy,
        include: rideIncludeRelations,
      }),
      prisma.ride.count({
        where,
      }),
    ]);

    return {
      items: items.map(mapRideRecord),
      total,
      page,
      pageSize,
    };
  },

  async findAll() {
    const rides = await prisma.ride.findMany({
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return rides.map(mapRideRecord);
  },

  async findSince(date: Date) {
    const rides = await prisma.ride.findMany({
      where: {
        createdAt: {
          gte: date,
        },
      },
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return rides.map(mapRideRecord);
  },

  async findById(id: string, db: DatabaseClient = prisma) {
    const ride = await db.ride.findUnique({
      where: { id },
      include: rideIncludeRelations,
    });

    return ride ? mapRideRecord(ride) : null;
  },

  async findByIdForOrganization(id: string, organizationId: string, db: DatabaseClient = prisma) {
    const ride = await db.ride.findFirst({
      where: { id, organizationId },
      include: rideIncludeRelations,
    });

    return ride ? mapRideRecord(ride) : null;
  },

  async findByDriverId(driverId: string, db: DatabaseClient = prisma) {
    const rides = await db.ride.findMany({
      where: { driverId },
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return rides.map(mapRideRecord);
  },

  async findActive(filters?: ActiveRideFilters) {
    const rides = await prisma.ride.findMany({
      where: buildRideWhere(filters, { activeOnly: true }),
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return rides.map(mapRideRecord);
  },

  async findDispatchActive() {
    const rides = await prisma.ride.findMany({
      where: {
        status: { in: ACTIVE_RIDE_STATUSES.filter((status) => status !== 'PENDING') },
      },
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return rides.map(mapRideRecord);
  },

  async findPending() {
    const rides = await prisma.ride.findMany({
      where: {
        status: 'PENDING',
      },
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return rides.map(mapRideRecord);
  },

  async findOldestPending(db: DatabaseClient = prisma) {
    const ride =
      (await db.ride.findFirst({
        where: {
          status: 'PENDING',
          corporateAccountId: {
            not: null,
          },
        },
        orderBy: {
          createdAt: 'asc',
        },
        include: rideIncludeRelations,
      })) ??
      (await db.ride.findFirst({
        where: {
          status: 'PENDING',
        },
        orderBy: {
          createdAt: 'asc',
        },
        include: rideIncludeRelations,
      }));

    return ride ? mapRideRecord(ride) : null;
  },

  async assignIfPending(
    id: string,
    payload: {
      driverId: string;
      vehicleId?: string;
      assignedAt: string;
    },
    db: DatabaseClient = prisma
  ) {
    const { count } = await db.ride.updateMany({
      where: {
        id,
        status: 'PENDING',
        driverId: null,
      },
      data: {
        driverId: payload.driverId,
        vehicleId: payload.vehicleId || null,
        status: 'ASSIGNED',
        cancelReason: null,
        assignedAt: new Date(payload.assignedAt),
        arrivedAt: null,
        startedAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelledBy: null,
      },
    });

    if (count !== 1) {
      return null;
    }

    const ride = await db.ride.findUnique({
      where: { id },
      include: rideIncludeRelations,
    });

    return ride ? mapRideRecord(ride) : null;
  },

  async findActiveByDriverId(driverId: string, db: DatabaseClient = prisma) {
    const ride = await db.ride.findFirst({
      where: {
        driverId,
        status: {
          in: ['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'],
        },
      },
      orderBy: rideOrderBy,
      include: rideIncludeRelations,
    });

    return ride ? mapRideRecord(ride) : null;
  },

  async create(payload: {
    id?: string;
    clientId?: string;
    driverId?: string;
    vehicleId?: string;
    dispatcherId?: string;
    corporateAccountId?: string;
    invoiceId?: string;
    pickupAddress: string;
    dropoffAddress: string;
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    distanceKm: number;
    durationMin: number;
    price: number;
    priceBeforeDiscount?: number;
    promoDiscount?: number;
    promoCodeId?: string;
    paymentMethod?: 'CASH' | 'CARD' | 'VOUCHER' | 'CORPORATE_ACCOUNT';
    pricingRuleSnapshot?: Array<{
      id: string;
      name: string;
      type: string;
      multiplier: number;
      flatRate?: number;
    }>;
    tariffZoneId?: string;
    status: RideStatus;
    notes?: string;
    assignedAt?: string;
  }, db: DatabaseClient = prisma) {
    const ride = await db.ride.create({
      data: {
        id: payload.id,
        clientId: payload.clientId,
        driverId: payload.driverId,
        vehicleId: payload.vehicleId,
        dispatcherId: payload.dispatcherId,
        corporateAccountId: payload.corporateAccountId,
        invoiceId: payload.invoiceId,
        pickupAddress: payload.pickupAddress,
        dropoffAddress: payload.dropoffAddress,
        pickupLat: payload.pickupLat,
        pickupLng: payload.pickupLng,
        dropoffLat: payload.dropoffLat,
        dropoffLng: payload.dropoffLng,
        distanceKm: payload.distanceKm,
        durationMin: payload.durationMin,
        price: payload.price,
        priceBeforeDiscount: payload.priceBeforeDiscount,
        promoDiscount: payload.promoDiscount,
        promoCodeId: payload.promoCodeId,
        paymentMethod: payload.paymentMethod,
        pricingRuleSnapshot: payload.pricingRuleSnapshot as Prisma.InputJsonValue | undefined,
        tariffZoneId: payload.tariffZoneId,
        status: payload.status,
        notes: payload.notes,
        assignedAt: payload.assignedAt ? new Date(payload.assignedAt) : undefined,
      },
      include: rideIncludeRelations,
    });

    return mapRideRecord(ride);
  },

  async update(
    id: string,
    payload: Partial<{
      clientId?: string | null;
      driverId?: string | null;
      vehicleId?: string | null;
      corporateAccountId?: string | null;
      invoiceId?: string | null;
      paymentMethod?: 'CASH' | 'CARD' | 'VOUCHER' | 'CORPORATE_ACCOUNT';
      status: RideStatus;
      notes?: string;
      cancelReason?: RideCancelReason | null;
      assignedAt?: string | null;
      arrivedAt?: string | null;
      startedAt?: string | null;
      completedAt?: string | null;
      cancelledAt?: string | null;
      cancelledBy?: string | null;
    }>,
    db: DatabaseClient = prisma
  ) {
    const ride = await db.ride.update({
      where: { id },
      data: {
        clientId:
          payload.clientId === undefined
            ? undefined
            : payload.clientId || null,
        driverId:
          payload.driverId === undefined
            ? undefined
            : payload.driverId || null,
        vehicleId:
          payload.vehicleId === undefined
            ? undefined
            : payload.vehicleId || null,
        corporateAccountId:
          payload.corporateAccountId === undefined
            ? undefined
            : payload.corporateAccountId || null,
        invoiceId:
          payload.invoiceId === undefined
            ? undefined
            : payload.invoiceId || null,
        paymentMethod: payload.paymentMethod,
        status: payload.status,
        notes: payload.notes,
        cancelReason: payload.cancelReason === undefined ? undefined : payload.cancelReason || null,
        assignedAt:
          payload.assignedAt === undefined ? undefined : payload.assignedAt ? new Date(payload.assignedAt) : null,
        arrivedAt:
          payload.arrivedAt === undefined ? undefined : payload.arrivedAt ? new Date(payload.arrivedAt) : null,
        startedAt:
          payload.startedAt === undefined ? undefined : payload.startedAt ? new Date(payload.startedAt) : null,
        completedAt:
          payload.completedAt === undefined ? undefined : payload.completedAt ? new Date(payload.completedAt) : null,
        cancelledAt:
          payload.cancelledAt === undefined ? undefined : payload.cancelledAt ? new Date(payload.cancelledAt) : null,
        cancelledBy:
          payload.cancelledBy === undefined ? undefined : payload.cancelledBy || null,
      },
      include: rideIncludeRelations,
    });

    return mapRideRecord(ride);
  },

  async countByStatus(status: RideStatus) {
    return prisma.ride.count({
      where: { status },
    });
  },

  async countByStatuses(statuses: RideStatus[]) {
    return prisma.ride.count({
      where: {
        status: {
          in: statuses,
        },
      },
    });
  },

  async countAll() {
    return prisma.ride.count();
  },

  async getCompletedAveragePrice() {
    const result = await prisma.ride.aggregate({
      where: {
        status: 'COMPLETED',
      },
      _avg: {
        price: true,
      },
    });

    return Number(result._avg.price ?? 0);
  },
};

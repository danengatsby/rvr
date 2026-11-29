import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import {
  RIDE_STATUSES,
  assignRideSchema,
  cancelRideSchema,
  reassignRideSchema,
  dispatcherRideCreateSchema,
  rideRatingSchema,
  updateRideStatusSchema,
} from '@taxi/shared';
import { prisma, runInTransaction } from '@/config/database';
import { notifyClientAboutRide } from '@/modules/client/client-ride-notifications';
import { phoneOrderClientService } from '@/modules/dispatch/application/services/phone-order-client.service';
import { rideRatingService } from '@/modules/rides/application/services/ride-rating.service';
import { createAssignDriverUseCase } from '@/modules/rides/application/use-cases/assign-driver.use-case';
import { createCreateRideUseCase } from '@/modules/rides/application/use-cases/create-ride.use-case';
import { createUpdateRideStatusUseCase } from '@/modules/rides/application/use-cases/update-ride-status.use-case';
import { createGetRideHistoryQuery } from '@/modules/rides/application/queries/get-ride-history.query';
import { createGetRideByIdQuery } from '@/modules/rides/application/queries/get-ride-by-id.query';
import { createGetRideStatsQuery } from '@/modules/rides/application/queries/get-ride-stats.query';
import { createListRidesQuery } from '@/modules/rides/application/queries/list-rides.query';
import { createRideAssignmentDomainEvents } from '@/modules/rides/domain/events/ride-assignment-events';
import { rideOfferStateService } from '@/modules/rides/infrastructure/services/ride-offer-state.service';
import { trackingService } from '@/modules/tracking/tracking.service';
import { outboxRepository } from '@/repositories/outbox.repository';
import { mapRideRecord, rideIncludeRelations } from '@/repositories/mappers';
import { driverRepositoryAdapter } from '@/modules/rides/infrastructure/repositories/drivers.repository.adapter';
import { rideRepositoryAdapter } from '@/modules/rides/infrastructure/repositories/rides.repository.adapter';
import { rideWriteTransactionAdapter } from '@/modules/rides/infrastructure/repositories/ride-write.transaction';
import { tariffZoneRepositoryAdapter } from '@/modules/rides/infrastructure/repositories/tariff-zones.repository.adapter';
import { mapServiceAdapter } from '@/modules/rides/infrastructure/services/maps.service.adapter';
import { pricingQuoteServiceAdapter } from '@/modules/rides/infrastructure/services/pricing-quote.service.adapter';
import { ConflictError, NotFoundError } from '@/shared/domain/domain.error';
import { rideGateway } from '@/websocket/ride.gateway';
import type { ActiveRideFilters, RideListFilters } from '@/modules/rides/domain/ports';
import type { RideStatus } from '@/types/models.types';

const listRidesQuery = createListRidesQuery(rideRepositoryAdapter);
const getRideByIdQuery = createGetRideByIdQuery(rideRepositoryAdapter);
const getRideHistoryQuery = createGetRideHistoryQuery();
const getRideStatsQuery = createGetRideStatsQuery(rideRepositoryAdapter);
const createRideUseCase = createCreateRideUseCase({
  rideWriter: rideWriteTransactionAdapter,
  driverRepository: driverRepositoryAdapter,
  tariffZoneRepository: tariffZoneRepositoryAdapter,
  pricingQuoteService: pricingQuoteServiceAdapter,
  mapService: mapServiceAdapter,
});
const updateRideStatusUseCase = createUpdateRideStatusUseCase({
  rideRepository: rideRepositoryAdapter,
  rideWriter: rideWriteTransactionAdapter,
});
const assignDriverUseCase = createAssignDriverUseCase({
  rideRepository: rideRepositoryAdapter,
  driverRepository: driverRepositoryAdapter,
  rideWriter: rideWriteTransactionAdapter,
});

const unwrap = <T>(result: { ok: boolean; value?: T; error?: Error }) => {
  if (!result.ok) {
    throw result.error;
  }

  return result.value as T;
};

const ACTIVE_RIDE_STATUSES = new Set<RideStatus>(['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS']);
const MAX_PAGE_SIZE = 100;

const parsePositiveInteger = (value: unknown, fallback: number) => {
  const parsedValue = Number(value);

  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    return fallback;
  }

  return parsedValue;
};

const parseQueryString = (value: unknown) => {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalizedValue = value.trim();
  return normalizedValue ? normalizedValue : undefined;
};

const parseRideStatus = (value: unknown, options?: { activeOnly?: boolean }) => {
  const normalizedValue = parseQueryString(value);

  if (!normalizedValue || !RIDE_STATUSES.includes(normalizedValue as RideStatus)) {
    return undefined;
  }

  const status = normalizedValue as RideStatus;

  if (options?.activeOnly && !ACTIVE_RIDE_STATUSES.has(status)) {
    return undefined;
  }

  return status;
};

const getRideListFilters = (request: Request): RideListFilters => ({
  status: parseRideStatus(request.query.status),
  search: parseQueryString(request.query.search),
});

const getActiveRideFilters = (request: Request): ActiveRideFilters => ({
  status: parseRideStatus(request.query.status, { activeOnly: true }),
  search: parseQueryString(request.query.search),
  driverId: parseQueryString(request.query.driverId),
  zone: parseQueryString(request.query.zone),
});

const resolveTrackingOrigin = (request: Request) => {
  const originHeader = request.get('origin')?.trim();

  if (originHeader) {
    return originHeader.replace(/\/+$/, '');
  }

  const forwardedProto = request.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = request.get('x-forwarded-host')?.split(',')[0]?.trim();
  const protocol = forwardedProto || request.protocol;
  const host = forwardedHost || request.get('host');

  return host ? `${protocol}://${host}` : '';
};

export const ridesController = {
  async list(request: Request, response: Response, next: NextFunction) {
    try {
      const page = parsePositiveInteger(request.query.page, 1);
      const pageSize = Math.min(parsePositiveInteger(request.query.pageSize, 10), MAX_PAGE_SIZE);

      response.json({
        data: await listRidesQuery.execute(page, pageSize, getRideListFilters(request)),
      });
    } catch (error) {
      next(error);
    }
  },

  async create(request: Request, response: Response, next: NextFunction) {
    try {
      const { clientPhone, clientName, ...payload } = dispatcherRideCreateSchema.parse(request.body);
      const organizationId = request.tenant?.organizationId ?? request.user?.organizationId;
      const clientId =
        clientPhone && organizationId
          ? await phoneOrderClientService.findOrCreateClientId(clientPhone, clientName, organizationId)
          : undefined;
      const ride = unwrap(
        await createRideUseCase.execute({
          ...payload,
          clientId,
          dispatcherId: request.user?.id,
        })
      );

      await trackingService.syncRideTracking(ride, request.tenant?.organizationId);
      rideGateway.emitUpdated(ride);
      response.status(201).json({ data: ride });
    } catch (error) {
      next(error);
    }
  },

  async getById(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getRideByIdQuery.execute(request.params.id) });
    } catch (error) {
      next(error);
    }
  },

  async history(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getRideHistoryQuery.execute(request.params.id) });
    } catch (error) {
      next(error);
    }
  },

  async trackingLink(request: Request, response: Response, next: NextFunction) {
    try {
      const trackingLink = await trackingService.getRideTrackingLink(request.params.id, request.tenant?.organizationId);

      if (!trackingLink) {
        throw new NotFoundError(`Ride ${request.params.id} was not found`, 'RIDE_NOT_FOUND');
      }

      response.json({
        data: {
          ...trackingLink,
          url: `${resolveTrackingOrigin(request)}/track/${trackingLink.token}`,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  async rate(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await rideRatingService.submitRideRating(
          request.params.id,
          request.user!.id,
          rideRatingSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async updateStatus(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = updateRideStatusSchema.parse(request.body);
      const ride = unwrap(
        await updateRideStatusUseCase.execute({
          rideId: request.params.id,
          status: payload.status,
          cancelReason: payload.cancelReason,
        })
      );

      await trackingService.syncRideTracking(ride, request.tenant?.organizationId);
      rideGateway.emitUpdated(ride);
      response.json({ data: ride });
    } catch (error) {
      next(error);
    }
  },

  async active(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await rideRepositoryAdapter.findActive(getActiveRideFilters(_request)) });
    } catch (error) {
      next(error);
    }
  },

  async assign(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = assignRideSchema.parse(request.body);
      const ride = unwrap(
        await assignDriverUseCase.execute({
          rideId: request.params.id,
          driverId: payload.driverId,
          requestedByUserId: request.user?.id,
        })
      );

      await trackingService.syncRideTracking(ride, request.tenant?.organizationId);
      rideGateway.emitUpdated(ride);
      response.json({ data: ride });
    } catch (error) {
      next(error);
    }
  },

  async reassign(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = reassignRideSchema.parse(request.body);
      const result = await runInTransaction(async (tx) => {
        const [ride, nextDriver] = await Promise.all([
          tx.ride.findUnique({
            where: { id: request.params.id },
            include: rideIncludeRelations,
          }),
          tx.driver.findUnique({
            where: { id: payload.driverId },
            include: {
              user: {
                select: {
                  isActive: true,
                },
              },
              currentVehicle: {
                select: {
                  id: true,
                  status: true,
                },
              },
            },
          }),
        ]);

        if (!ride) {
          throw new NotFoundError(`Ride ${request.params.id} was not found`, 'RIDE_NOT_FOUND');
        }

        if (!ride.driverId || (ride.status !== 'ASSIGNED' && ride.status !== 'DRIVER_ON_WAY')) {
          throw new ConflictError('Cursa nu poate fi reasignată în statusul curent.', 'RIDE_NOT_REASSIGNABLE');
        }

        if (!nextDriver || nextDriver.status !== 'DISPONIBIL' || !nextDriver.user?.isActive || nextDriver.currentVehicle?.status !== 'ACTIV') {
          throw new ConflictError('Șoferul selectat nu este disponibil pentru reasignare.', 'DRIVER_NOT_AVAILABLE');
        }

        if (!nextDriver.currentVehicleId) {
          throw new ConflictError('Șoferul selectat nu are vehicul activ alocat.', 'DRIVER_NOT_AVAILABLE');
        }

        if (ride.driverId === nextDriver.id) {
          throw new ConflictError('Cursa este deja alocată șoferului selectat.', 'RIDE_ALREADY_ASSIGNED_TO_DRIVER');
        }

        await Promise.all([
          tx.driver.update({
            where: { id: ride.driverId },
            data: { status: 'DISPONIBIL' },
          }),
          tx.driver.update({
            where: { id: nextDriver.id },
            data: { status: 'PENDING_RESPONSE' },
          }),
        ]);

        const updatedRide = await tx.ride.update({
          where: { id: request.params.id },
          data: {
            driverId: nextDriver.id,
            vehicleId: nextDriver.currentVehicleId,
            status: 'ASSIGNED',
            cancelReason: null,
            assignedAt: new Date(),
            arrivedAt: null,
            startedAt: null,
            completedAt: null,
            cancelledAt: null,
            cancelledBy: null,
          },
          include: rideIncludeRelations,
        });

        await tx.auditLog.create({
          data: {
            userId: request.user?.id,
            action: 'RIDE_REASSIGNED',
            entityType: 'Ride',
            entityId: request.params.id,
            newData: {
              previousDriverId: ride.driverId,
              newDriverId: nextDriver.id,
              reason: payload.reason,
            } as Prisma.InputJsonValue,
          },
        });

        for (const event of createRideAssignmentDomainEvents({
          rideId: updatedRide.id,
          driverId: nextDriver.id,
          vehicleId: nextDriver.currentVehicleId ?? undefined,
          previousDriverId: ride.driverId ?? undefined,
          previousVehicleId: ride.vehicleId ?? undefined,
          source: 'MANUAL_REASSIGN',
          requestedByUserId: request.user?.id,
          reason: payload.reason,
        })) {
          await outboxRepository.enqueue(event, tx);
        }

        return {
          ride: mapRideRecord(updatedRide),
          previousDriverId: ride.driverId,
          newDriverId: nextDriver.id,
        };
      });

      await rideOfferStateService.clearRide(request.params.id);
      await trackingService.syncRideTracking(result.ride, request.tenant?.organizationId);
      rideGateway.emitReassigned({
        rideId: request.params.id,
        previousDriverId: result.previousDriverId,
        newDriverId: result.newDriverId,
        reason: payload.reason,
      });
      rideGateway.emitUpdated(result.ride);

      response.json({ data: result.ride });
    } catch (error) {
      next(error);
    }
  },

  async cancel(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = cancelRideSchema.parse(request.body);
      const result = await runInTransaction(async (tx) => {
        const ride = await tx.ride.findUnique({
          where: { id: request.params.id },
          include: rideIncludeRelations,
        });

        if (!ride) {
          throw new NotFoundError(`Ride ${request.params.id} was not found`, 'RIDE_NOT_FOUND');
        }

        if (ride.status === 'COMPLETED' || ride.status === 'CANCELLED') {
          throw new ConflictError('Cursa este deja închisă operațional.', 'RIDE_ALREADY_FINISHED');
        }

        if (ride.driverId) {
          await tx.driver.update({
            where: { id: ride.driverId },
            data: { status: 'DISPONIBIL' },
          });
        }

        const updatedRide = await tx.ride.update({
          where: { id: request.params.id },
          data: {
            status: 'CANCELLED',
            cancelReason: payload.reason,
            cancelledAt: new Date(),
            cancelledBy: request.user?.id ?? null,
          },
          include: rideIncludeRelations,
        });

        await tx.auditLog.create({
          data: {
            userId: request.user?.id,
            action: 'RIDE_CANCELLED',
            entityType: 'Ride',
            entityId: request.params.id,
            newData: {
              reason: payload.reason,
              notes: payload.notes ?? null,
            } as Prisma.InputJsonValue,
          },
        });

        await outboxRepository.enqueue(
          {
            type: 'ride.cancelled',
            aggregateType: 'ride',
            aggregateId: updatedRide.id,
            occurredAt: new Date().toISOString(),
            payload: {
              rideId: updatedRide.id,
              driverId: ride.driverId ?? undefined,
            },
          },
          tx
        );

        return mapRideRecord(updatedRide);
      });

      await rideOfferStateService.clearRide(request.params.id);
      await trackingService.syncRideTracking(result, request.tenant?.organizationId);
      rideGateway.emitCancelled({
        rideId: request.params.id,
        reason: payload.reason,
      });
      rideGateway.emitUpdated(result);
      notifyClientAboutRide(result, 'cancelled');

      response.json({ data: result });
    } catch (error) {
      next(error);
    }
  },

  async stats(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getRideStatsQuery.execute() });
    } catch (error) {
      next(error);
    }
  },
};

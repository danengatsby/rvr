import { Prisma } from '@prisma/client';
import type { ClientSavedAddressRecord, PaymentRecord, PublicRideTrackingState, RideRating } from '@taxi/shared';
import { prisma, runInTransaction } from '@/config/database';
import { billingService } from '@/modules/billing/billing.service';
import { cardPreauthService } from '@/modules/payments/card-preauth.service';
import { paymentsService } from '@/modules/payments/payments.service';
import { createCreateRideUseCase } from '@/modules/rides/application/use-cases/create-ride.use-case';
import { driverRepositoryAdapter } from '@/modules/rides/infrastructure/repositories/drivers.repository.adapter';
import { rideWriteTransactionAdapter } from '@/modules/rides/infrastructure/repositories/ride-write.transaction';
import { tariffZoneRepositoryAdapter } from '@/modules/rides/infrastructure/repositories/tariff-zones.repository.adapter';
import { mapServiceAdapter } from '@/modules/rides/infrastructure/services/maps.service.adapter';
import { pricingQuoteServiceAdapter } from '@/modules/rides/infrastructure/services/pricing-quote.service.adapter';
import { trackingService } from '@/modules/tracking/tracking.service';
import { mapRideRecord, rideIncludeRelations } from '@/repositories/mappers';
import { outboxRepository } from '@/repositories/outbox.repository';
import { ConflictError, NotFoundError } from '@/shared/domain/domain.error';
import { logger } from '@/utils/logger';

const createRideUseCase = createCreateRideUseCase({
  rideWriter: rideWriteTransactionAdapter,
  driverRepository: driverRepositoryAdapter,
  tariffZoneRepository: tariffZoneRepositoryAdapter,
  pricingQuoteService: pricingQuoteServiceAdapter,
  mapService: mapServiceAdapter,
});

const rideRatingInclude = Prisma.validator<Prisma.RideRatingInclude>()({
  ride: {
    select: {
      pickupAddress: true,
      dropoffAddress: true,
      status: true,
    },
  },
});

type ClientRideRatingEntity = Prisma.RideRatingGetPayload<{ include: typeof rideRatingInclude }>;
const savedAddressSelect = Prisma.validator<Prisma.ClientSavedAddressSelect>()({
  id: true,
  label: true,
  address: true,
  lat: true,
  lng: true,
  lastUsedAt: true,
  createdAt: true,
  updatedAt: true,
});

type ClientSavedAddressEntity = Prisma.ClientSavedAddressGetPayload<{ select: typeof savedAddressSelect }>;

const toNumber = (value: Prisma.Decimal | number | null | undefined) => Number(value ?? 0);
const toTimestamp = (value?: Date | null) => value?.toISOString();
const roundScore = (value: number) => Number(value.toFixed(2));

const toRideRatingRecord = (rating: ClientRideRatingEntity): RideRating => ({
  id: rating.id,
  rideId: rating.rideId,
  driverId: rating.driverId,
  score: rating.score as RideRating['score'],
  comment: rating.comment ?? undefined,
  ratedBy: rating.ratedBy ?? undefined,
  createdAt: toTimestamp(rating.createdAt) ?? '',
  pickupAddress: rating.ride.pickupAddress,
  dropoffAddress: rating.ride.dropoffAddress,
  rideStatus: rating.ride.status,
});

const toSavedAddressRecord = (savedAddress: ClientSavedAddressEntity): ClientSavedAddressRecord => ({
  id: savedAddress.id,
  label: savedAddress.label,
  address: savedAddress.address,
  lat: savedAddress.lat === null ? undefined : toNumber(savedAddress.lat),
  lng: savedAddress.lng === null ? undefined : toNumber(savedAddress.lng),
  lastUsedAt: toTimestamp(savedAddress.lastUsedAt) ?? '',
  createdAt: toTimestamp(savedAddress.createdAt) ?? '',
  updatedAt: toTimestamp(savedAddress.updatedAt) ?? '',
});

const unwrap = <T>(result: { ok: boolean; value?: T; error?: Error }) => {
  if (!result.ok) {
    throw result.error;
  }

  return result.value as T;
};

type PriceEstimateInput = {
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
  promoCode?: string;
};

export const clientService = {
  async getProfile(clientId: string) {
    const client = await prisma.client.findFirst({
      where: {
        id: clientId,
      },
    });

    if (!client) {
      throw new NotFoundError('Clientul nu există.', 'CLIENT_NOT_FOUND');
    }

    return {
      id: client.id,
      phone: client.phone,
      name: client.name ?? undefined,
      email: client.email ?? undefined,
      organizationId: client.organizationId ?? '',
      createdAt: client.createdAt.toISOString(),
      updatedAt: client.updatedAt.toISOString(),
    };
  },

  async listSavedAddresses(clientId: string): Promise<ClientSavedAddressRecord[]> {
    const savedAddresses = await prisma.clientSavedAddress.findMany({
      where: {
        clientId,
      },
      orderBy: [{ lastUsedAt: 'desc' }, { createdAt: 'desc' }],
      select: savedAddressSelect,
    });

    return savedAddresses.map(toSavedAddressRecord);
  },

  async createSavedAddress(
    clientId: string,
    payload: { label: string; address: string; lat?: number; lng?: number }
  ): Promise<ClientSavedAddressRecord> {
    const client = await prisma.client.findFirst({
      where: {
        id: clientId,
      },
      select: {
        id: true,
        organizationId: true,
      },
    });

    if (!client) {
      throw new NotFoundError('Clientul nu există.', 'CLIENT_NOT_FOUND');
    }

    const label = payload.label.trim();
    const address = payload.address.trim();
    const now = new Date();

    const existingSavedAddress = await prisma.clientSavedAddress.findFirst({
      where: {
        clientId,
        label,
        address,
      },
      select: savedAddressSelect,
    });

    if (existingSavedAddress) {
      const updatedSavedAddress = await prisma.clientSavedAddress.update({
        where: {
          id: existingSavedAddress.id,
        },
        data: {
          lat: payload.lat ?? existingSavedAddress.lat ?? undefined,
          lng: payload.lng ?? existingSavedAddress.lng ?? undefined,
          lastUsedAt: now,
        },
        select: savedAddressSelect,
      });

      return toSavedAddressRecord(updatedSavedAddress);
    }

    const savedAddress = await prisma.clientSavedAddress.create({
      data: {
        clientId,
        organizationId: client.organizationId ?? undefined,
        label,
        address,
        lat: payload.lat,
        lng: payload.lng,
        lastUsedAt: now,
      },
      select: savedAddressSelect,
    });

    return toSavedAddressRecord(savedAddress);
  },

  async markSavedAddressUsed(clientId: string, savedAddressId: string): Promise<ClientSavedAddressRecord> {
    const savedAddress = await prisma.clientSavedAddress.findFirst({
      where: {
        id: savedAddressId,
        clientId,
      },
      select: {
        id: true,
      },
    });

    if (!savedAddress) {
      throw new NotFoundError('Adresa favorită nu există.', 'SAVED_ADDRESS_NOT_FOUND');
    }

    const updatedSavedAddress = await prisma.clientSavedAddress.update({
      where: {
        id: savedAddressId,
      },
      data: {
        lastUsedAt: new Date(),
      },
      select: savedAddressSelect,
    });

    return toSavedAddressRecord(updatedSavedAddress);
  },

  async deleteSavedAddress(clientId: string, savedAddressId: string) {
    const savedAddress = await prisma.clientSavedAddress.findFirst({
      where: {
        id: savedAddressId,
        clientId,
      },
      select: {
        id: true,
      },
    });

    if (!savedAddress) {
      throw new NotFoundError('Adresa favorită nu există.', 'SAVED_ADDRESS_NOT_FOUND');
    }

    await prisma.clientSavedAddress.delete({
      where: {
        id: savedAddressId,
      },
    });

    return {
      id: savedAddressId,
    };
  },

  async getPriceEstimate(input: PriceEstimateInput) {
    const pickup =
      input.pickupLat !== undefined && input.pickupLng !== undefined
        ? { lat: input.pickupLat, lng: input.pickupLng }
        : await mapServiceAdapter.geocodeAddress(input.pickupAddress);
    const dropoff =
      input.dropoffLat !== undefined && input.dropoffLng !== undefined
        ? { lat: input.dropoffLat, lng: input.dropoffLng }
        : await mapServiceAdapter.geocodeAddress(input.dropoffAddress);

    const route = await mapServiceAdapter.estimateRoute(pickup, dropoff);
    const zone =
      (await tariffZoneRepositoryAdapter.findContainingCoordinates(pickup)) ??
      (await tariffZoneRepositoryAdapter.findDefault());
    const fare = unwrap(
      await pricingQuoteServiceAdapter.quote({
        zone,
        distanceKm: route.distanceKm,
        durationMin: route.durationMin,
        promoCode: input.promoCode,
      })
    );

    return {
      pickup,
      dropoff,
      distanceKm: route.distanceKm,
      durationMin: route.durationMin,
      price: fare.amount,
      priceBeforeDiscount: fare.priceBeforeDiscount,
      promoDiscount: fare.promoDiscount,
      zoneName: zone?.name,
      appliedPricingRules: fare.pricingRuleSnapshot.map((rule) => rule.name),
    };
  },

  async createRide(
    clientId: string,
    input: {
      pickupAddress: string;
      dropoffAddress: string;
      pickupLat?: number;
      pickupLng?: number;
      dropoffLat?: number;
      dropoffLng?: number;
      promoCode?: string;
      notes?: string;
      paymentMethod?: 'CASH' | 'CARD' | 'VOUCHER' | 'CORPORATE_ACCOUNT';
      corporateAccountId?: string;
      paymentIntentId?: string;
      name?: string;
      email?: string;
    }
  ) {
    const client = await prisma.client.findFirst({
      where: {
        id: clientId,
      },
    });

    if (!client) {
      throw new NotFoundError('Clientul nu există.', 'CLIENT_NOT_FOUND');
    }

    if (input.paymentMethod === 'CORPORATE_ACCOUNT') {
      if (!input.corporateAccountId) {
        throw new ConflictError('Contul corporate este obligatoriu pentru această metodă de plată.', 'CORPORATE_ACCOUNT_REQUIRED');
      }

      const corporateAccount = await prisma.corporateAccount.findFirst({
        where: {
          id: input.corporateAccountId,
          isActive: true,
        },
      });

      if (!corporateAccount) {
        throw new NotFoundError('Contul corporate nu există.', 'CORPORATE_ACCOUNT_NOT_FOUND');
      }
    }

    if (input.name || input.email) {
      await prisma.client.update({
        where: {
          id: clientId,
        },
        data: {
          name: input.name ?? undefined,
          email: input.email ?? undefined,
        },
      });
    }

    const paymentMethod = input.paymentMethod ?? 'CARD';
    const executeCreateRide = async () =>
      unwrap(
        await createRideUseCase.execute({
          pickupAddress: input.pickupAddress,
          dropoffAddress: input.dropoffAddress,
          pickupLat: input.pickupLat,
          pickupLng: input.pickupLng,
          dropoffLat: input.dropoffLat,
          dropoffLng: input.dropoffLng,
          promoCode: input.promoCode,
          notes: input.notes,
          clientId,
          paymentMethod,
          corporateAccountId: input.corporateAccountId,
        })
      );

    if (paymentMethod !== 'CARD' || !cardPreauthService.isEnabled()) {
      return executeCreateRide();
    }

    // Card rides need the fare held on the card first (see cardPreauthService).
    if (!input.paymentIntentId) {
      throw new ConflictError('Confirmă întâi plata cu cardul.', 'CARD_PREAUTH_REQUIRED');
    }

    const quote = await clientService.getPriceEstimate(input);
    const paymentIntent = await cardPreauthService.assertUsableForRide(input.paymentIntentId, clientId, quote.price);
    let ride: Awaited<ReturnType<typeof executeCreateRide>>;

    try {
      ride = await executeCreateRide();
    } catch (error) {
      await cardPreauthService.release(paymentIntent.id);
      throw error;
    }

    try {
      await cardPreauthService.attachToRide(paymentIntent, ride);
    } catch (error) {
      // The ride exists already; without the link it falls back to paying after the ride.
      await cardPreauthService.release(paymentIntent.id);
      logger.error('Could not attach card pre-authorization to ride', { rideId: ride.id, error });
    }

    return ride;
  },

  /** Holds the quoted fare on the client's card before a card ride is ordered. */
  async preauthorizeCard(
    clientId: string,
    organizationId: string,
    input: PriceEstimateInput
  ) {
    const quote = await clientService.getPriceEstimate(input);

    return cardPreauthService.preauthorize({ clientId, organizationId, amount: quote.price });
  },

  async getRide(clientId: string, rideId: string) {
    const ride = await prisma.ride.findFirst({
      where: {
        id: rideId,
        clientId,
      },
      include: rideIncludeRelations,
    });

    if (!ride) {
      throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
    }

    return mapRideRecord(ride);
  },

  async getRidePayment(clientId: string, rideId: string): Promise<PaymentRecord | null> {
    const ride = await prisma.ride.findFirst({
      where: {
        id: rideId,
        clientId,
      },
      select: {
        id: true,
      },
    });

    if (!ride) {
      throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
    }

    return paymentsService.getByRideId(rideId);
  },

  async createRidePaymentIntent(clientId: string, rideId: string, receiptEmail?: string) {
    const ride = await prisma.ride.findFirst({
      where: {
        id: rideId,
        clientId,
      },
      select: {
        id: true,
      },
    });

    if (!ride) {
      throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
    }

    return paymentsService.createPaymentIntent(rideId, receiptEmail);
  },

  async syncRidePayment(clientId: string, rideId: string): Promise<PaymentRecord> {
    const ride = await prisma.ride.findFirst({
      where: {
        id: rideId,
        clientId,
      },
      select: {
        id: true,
      },
    });

    if (!ride) {
      throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
    }

    const payment = await paymentsService.syncPaymentIntentStatus(rideId);

    if (!payment) {
      throw new ConflictError('Plata nu a putut fi sincronizată în acest moment.', 'PAYMENT_SYNC_UNAVAILABLE');
    }

    return payment;
  },

  async getRideTrackingState(
    clientId: string,
    rideId: string,
    organizationId?: string | null
  ): Promise<PublicRideTrackingState> {
    const ride = await prisma.ride.findFirst({
      where: {
        id: rideId,
        clientId,
      },
      select: {
        id: true,
        organizationId: true,
      },
    });

    if (!ride) {
      throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
    }

    const trackingLink = await trackingService.getRideTrackingLink(rideId, organizationId ?? ride.organizationId);
    const trackingState = trackingLink
      ? await trackingService.getPublicTrackingState(trackingLink.token, organizationId ?? ride.organizationId)
      : null;

    if (!trackingState) {
      throw new ConflictError('Tracking-ul cursei nu este disponibil în acest moment.', 'RIDE_TRACKING_NOT_AVAILABLE');
    }

    return trackingState;
  },

  async listRideHistory(clientId: string) {
    const rides = await prisma.ride.findMany({
      where: {
        clientId,
      },
      include: rideIncludeRelations,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return rides.map(mapRideRecord);
  },

  async cancelRide(clientId: string, rideId: string) {
    return runInTransaction(async (tx) => {
      const ride = await tx.ride.findFirst({
        where: {
          id: rideId,
          clientId,
        },
        include: {
          driver: true,
        },
      });

      if (!ride) {
        throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
      }

      if (ride.status === 'COMPLETED' || ride.status === 'CANCELLED') {
        throw new ConflictError('Cursa nu mai poate fi anulată.', 'RIDE_ALREADY_FINISHED');
      }

      if (ride.driverId) {
        await tx.driver.update({
          where: {
            id: ride.driverId,
          },
          data: {
            status: 'DISPONIBIL',
          },
        });
      }

      const updatedRide = await tx.ride.update({
        where: {
          id: rideId,
        },
        data: {
          status: 'CANCELLED',
          cancelReason: 'CLIENT_REQUEST',
          cancelledAt: new Date(),
          cancelledBy: null,
        },
        include: rideIncludeRelations,
      });

      // Same follow-up as a dispatcher cancellation: frees the driver's offer, notifies
      // dispatch and releases any amount held on the client's card.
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
  },

  async submitRideRating(clientId: string, rideId: string, payload: { score: number; comment?: string }) {
    return runInTransaction(async (tx) => {
      const ride = await tx.ride.findFirst({
        where: {
          id: rideId,
          clientId,
        },
        select: {
          id: true,
          driverId: true,
          status: true,
          organizationId: true,
        },
      });

      if (!ride) {
        throw new NotFoundError('Cursa nu există.', 'RIDE_NOT_FOUND');
      }

      if (ride.status !== 'COMPLETED') {
        throw new ConflictError('Poți evalua doar curse finalizate.', 'RIDE_RATING_NOT_ALLOWED');
      }

      if (!ride.driverId) {
        throw new ConflictError('Cursa nu are un șofer asociat pentru evaluare.', 'RIDE_DRIVER_MISSING');
      }

      const rating = await tx.rideRating.upsert({
        where: {
          rideId,
        },
        update: {
          score: payload.score,
          comment: payload.comment?.trim() || null,
          ratedBy: null,
        },
        create: {
          rideId,
          driverId: ride.driverId,
          score: payload.score,
          comment: payload.comment?.trim() || null,
          ratedBy: null,
          organizationId: ride.organizationId ?? undefined,
        },
        include: rideRatingInclude,
      });

      const aggregate = await tx.rideRating.aggregate({
        where: {
          driverId: ride.driverId,
        },
        _avg: {
          score: true,
        },
      });

      await tx.driver.update({
        where: {
          id: ride.driverId,
        },
        data: {
          ratingAvg: roundScore(aggregate._avg.score ?? 5),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: null,
          action: 'RIDE_RATED_BY_CLIENT',
          entityType: 'Ride',
          entityId: rideId,
          newData: {
            score: payload.score,
            comment: payload.comment?.trim() || null,
            driverId: ride.driverId,
            clientId,
          } as Prisma.InputJsonValue,
          organizationId: ride.organizationId ?? undefined,
        },
      });

      return toRideRatingRecord(rating);
    });
  },

  async listInvoices(clientId: string) {
    return billingService.listInvoicesForClient(clientId);
  },
};

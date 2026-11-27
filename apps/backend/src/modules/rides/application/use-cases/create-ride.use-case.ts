import { randomUUID } from 'node:crypto';
import type { DomainValidationError } from '@/modules/rides/domain/errors/domain.error';
import { createRideAssignmentDomainEvents } from '@/modules/rides/domain/events/ride-assignment-events';
import type {
  DriverRepositoryPort,
  MapServicePort,
  PricingQuotePort,
  RideWriteTransactionPort,
  TariffZoneRepositoryPort,
} from '@/modules/rides/domain/ports';
import { ok, type Result } from '@/modules/rides/domain/result';
import { rankDriversForDispatch } from '@/modules/dispatch/domain/services/driver-ranking.domain-service';
import { Coordinates } from '@/modules/rides/domain/value-objects/coordinates.vo';
import type { CreateRideCommand } from '@/modules/rides/application/commands/create-ride.command';
import type { RideRecord } from '@/types/models.types';

type CreateRideUseCaseDependencies = {
  rideWriter: RideWriteTransactionPort;
  driverRepository: DriverRepositoryPort;
  tariffZoneRepository: TariffZoneRepositoryPort;
  pricingQuoteService: PricingQuotePort;
  mapService: MapServicePort;
};

export const createCreateRideUseCase = ({
  rideWriter,
  driverRepository,
  tariffZoneRepository,
  pricingQuoteService,
  mapService,
}: CreateRideUseCaseDependencies) => ({
  async execute(command: CreateRideCommand): Promise<Result<RideRecord, DomainValidationError>> {
    const pickupCoordinatesCandidate =
      command.pickupLat !== undefined && command.pickupLng !== undefined
        ? { lat: command.pickupLat, lng: command.pickupLng }
        : await mapService.geocodeAddress(command.pickupAddress);
    const dropoffCoordinatesCandidate =
      command.dropoffLat !== undefined && command.dropoffLng !== undefined
        ? { lat: command.dropoffLat, lng: command.dropoffLng }
        : await mapService.geocodeAddress(command.dropoffAddress);

    const pickupCoordinates = Coordinates.create(pickupCoordinatesCandidate.lat, pickupCoordinatesCandidate.lng);
    if (!pickupCoordinates.ok) {
      return pickupCoordinates;
    }

    const dropoffCoordinates = Coordinates.create(dropoffCoordinatesCandidate.lat, dropoffCoordinatesCandidate.lng);
    if (!dropoffCoordinates.ok) {
      return dropoffCoordinates;
    }

    const routeEstimate = await mapService.estimateRoute(pickupCoordinates.value, dropoffCoordinates.value);
    const resolvedZone =
      (await tariffZoneRepository.findContainingCoordinates(pickupCoordinates.value)) ??
      (await tariffZoneRepository.findDefault());
    const fare = await pricingQuoteService.quote({
      zone: resolvedZone,
      distanceKm: routeEstimate.distanceKm,
      durationMin: routeEstimate.durationMin,
      promoCode: command.promoCode,
    });

    if (!fare.ok) {
      return fare;
    }

    const availableDrivers = await driverRepository.findAvailableForAllocation();
    const activeShiftDriverIds = new Set(
      await driverRepository.findActiveShiftDriverIds(availableDrivers.map((driver) => driver.id))
    );
    const allocation =
      (
        await rankDriversForDispatch(pickupCoordinates.value, availableDrivers, activeShiftDriverIds, {
          ridePrice: fare.value.amount,
          corporateAccountId: command.corporateAccountId,
        })
      )[0] ?? null;

    const rideId = randomUUID();
    const events = allocation
      ? createRideAssignmentDomainEvents({
          rideId,
          driverId: allocation.driver.id,
          vehicleId: allocation.driver.currentVehicleId,
          source: 'CREATE_RIDE',
          requestedByUserId: command.dispatcherId,
          score: {
            ...allocation.score,
            hasActiveShift: allocation.hasActiveShift,
          },
        })
      : [];

    const ride = await rideWriter.createRide({
      id: rideId,
      clientId: command.clientId,
      dispatcherId: command.dispatcherId,
      driverId: allocation?.driver.id,
      vehicleId: allocation?.driver.currentVehicleId,
      corporateAccountId: command.corporateAccountId,
      pickupAddress: command.pickupAddress,
      dropoffAddress: command.dropoffAddress,
      pickupLat: pickupCoordinates.value.lat,
      pickupLng: pickupCoordinates.value.lng,
      dropoffLat: dropoffCoordinates.value.lat,
      dropoffLng: dropoffCoordinates.value.lng,
      distanceKm: routeEstimate.distanceKm,
      durationMin: routeEstimate.durationMin,
      price: fare.value.amount,
      priceBeforeDiscount: fare.value.priceBeforeDiscount,
      promoDiscount: fare.value.promoDiscount,
      promoCodeId: fare.value.promoCodeId,
      paymentMethod: command.paymentMethod,
      pricingRuleSnapshot: fare.value.pricingRuleSnapshot,
      tariffZoneId: resolvedZone?.id,
      status: allocation ? 'ASSIGNED' : 'PENDING',
      notes: command.notes,
      assignedAt: allocation ? new Date().toISOString() : undefined,
    }, events);

    try {
      await pricingQuoteService.markPromoCodeUsed(fare.value.promoCodeId);
    } catch {
      // Ride creation should not fail if promo usage accounting is temporarily unavailable.
    }

    return ok(ride);
  },
});

import { describe, expect, it, vi } from 'vitest';
import { createCreateRideUseCase } from '@/modules/rides/application/use-cases/create-ride.use-case';
import type {
  DriverRepositoryPort,
  MapServicePort,
  PricingQuotePort,
  RideWriteTransactionPort,
  TariffZoneRepositoryPort,
} from '@/modules/rides/domain/ports';
import { ok } from '@/modules/rides/domain/result';

describe('createCreateRideUseCase', () => {
  it('assigns the nearest driver and publishes a domain event', async () => {
    const rideWriter: RideWriteTransactionPort = {
      createRide: vi.fn(async (payload, events = []) => ({
        id: payload.id ?? events[0]?.payload.rideId ?? 'ride-1',
        ...payload,
        zoneName: 'Centru',
        createdAt: new Date().toISOString(),
      })),
      updateRide: vi.fn(async (id, payload) => ({
        id,
        pickupAddress: 'Pickup point',
        dropoffAddress: 'Dropoff point',
        pickupLat: 44.427,
        pickupLng: 26.103,
        dropoffLat: 44.43,
        dropoffLng: 26.11,
        distanceKm: 7.2,
        durationMin: 18,
        price: 38.24,
        tariffZoneId: 'zone-centru',
        status: 'ASSIGNED',
        dispatcherId: 'dispatcher-1',
        driverId: 'driver-nearest',
        vehicleId: 'vehicle-1',
        notes: 'Priority ride',
        assignedAt: payload.assignedAt ?? new Date().toISOString(),
        zoneName: 'Centru',
        createdAt: new Date().toISOString(),
      })),
    };
    const driverRepository: DriverRepositoryPort = {
      findAvailableForAllocation: vi.fn(async () => [
        {
          id: 'driver-nearest',
          fullName: 'Mihai Pavel',
          phone: '0722000101',
          cnp: '',
          address: '',
          licenseNumber: 'B1234567',
          licenseCategory: 'B',
          licenseExpiry: '2027-06-15',
          ratingAvg: 4.9,
          totalRides: 100,
          totalKm: 1000,
          status: 'DISPONIBIL',
          currentVehicleId: 'vehicle-1',
          currentVehiclePlate: 'B-101-TAX',
          hiredAt: '2021-03-01',
          currentLat: 44.4268,
          currentLng: 26.1025,
        },
        {
          id: 'driver-far',
          fullName: 'Alina Dobre',
          phone: '0722000102',
          cnp: '',
          address: '',
          licenseNumber: 'B7654321',
          licenseCategory: 'B',
          licenseExpiry: '2027-06-15',
          ratingAvg: 4.7,
          totalRides: 100,
          totalKm: 1000,
          status: 'DISPONIBIL',
          currentVehicleId: 'vehicle-2',
          currentVehiclePlate: 'B-202-TAX',
          hiredAt: '2021-03-01',
          currentLat: 44.501,
          currentLng: 26.2,
        },
      ]),
      findActiveShiftDriverIds: vi.fn(async () => ['driver-nearest']),
      findById: vi.fn(),
    };
    const tariffZoneRepository: TariffZoneRepositoryPort = {
      findById: vi.fn(),
      findContainingCoordinates: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
      findByName: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
      findDefault: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
    };
    const pricingQuoteService: PricingQuotePort = {
      quote: vi.fn(async () =>
        ok({
          amount: 38.24,
          priceBeforeDiscount: 38.24,
          promoDiscount: 0,
          pricingRuleSnapshot: [],
        })
      ),
      markPromoCodeUsed: vi.fn(async () => undefined),
    };
    const mapService: MapServicePort = {
      geocodeAddress: vi.fn(async (address: string) => ({
        lat: address.includes('Pickup') ? 44.427 : 44.43,
        lng: address.includes('Pickup') ? 26.103 : 26.11,
      })),
      estimateRoute: vi.fn(async () => ({
        distanceKm: 7.2,
        durationMin: 18,
        etaMin: 18,
      })),
    };
    const useCase = createCreateRideUseCase({
      rideWriter,
      driverRepository,
      tariffZoneRepository,
      pricingQuoteService,
      mapService,
    });

    const result = await useCase.execute({
      pickupAddress: 'Pickup point',
      dropoffAddress: 'Dropoff point',
      dispatcherId: 'dispatcher-1',
      notes: 'Priority ride',
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      throw new Error('Expected use case to succeed');
    }

    expect(result.value.driverId).toBe('driver-nearest');
    expect(result.value.distanceKm).toBe(7.2);
    expect(result.value.durationMin).toBe(18);
    expect(mapService.estimateRoute).toHaveBeenCalledWith(
      { lat: 44.427, lng: 26.103 },
      { lat: 44.43, lng: 26.11 }
    );
    expect(rideWriter.createRide).toHaveBeenCalledTimes(1);
    expect(rideWriter.updateRide).not.toHaveBeenCalled();
    expect(rideWriter.createRide).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.any(String),
        driverId: 'driver-nearest',
        vehicleId: 'vehicle-1',
        status: 'ASSIGNED',
      }),
      expect.arrayContaining([
        expect.objectContaining({
          type: 'ride.assignment-requested',
          aggregateType: 'ride',
          aggregateId: expect.any(String),
          payload: expect.objectContaining({
            driverId: 'driver-nearest',
            vehicleId: 'vehicle-1',
            source: 'CREATE_RIDE',
          }),
        }),
        expect.objectContaining({
          type: 'ride.assigned',
          aggregateType: 'ride',
          aggregateId: expect.any(String),
          payload: expect.objectContaining({
            driverId: 'driver-nearest',
            vehicleId: 'vehicle-1',
          }),
        }),
      ])
    );
  });

  it('creates a pending ride when no driver is available', async () => {
    const rideWriter: RideWriteTransactionPort = {
      createRide: vi.fn(async (payload) => ({
        id: 'ride-pending-1',
        ...payload,
        zoneName: 'Centru',
        createdAt: new Date().toISOString(),
      })),
      updateRide: vi.fn(),
    };
    const driverRepository: DriverRepositoryPort = {
      findAvailableForAllocation: vi.fn(async () => []),
      findActiveShiftDriverIds: vi.fn(async () => []),
      findById: vi.fn(),
    };
    const tariffZoneRepository: TariffZoneRepositoryPort = {
      findById: vi.fn(),
      findContainingCoordinates: vi.fn(async () => null),
      findByName: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
      findDefault: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
    };
    const pricingQuoteService: PricingQuotePort = {
      quote: vi.fn(async () =>
        ok({
          amount: 38.24,
          priceBeforeDiscount: 38.24,
          promoDiscount: 0,
          pricingRuleSnapshot: [],
        })
      ),
      markPromoCodeUsed: vi.fn(async () => undefined),
    };
    const mapService: MapServicePort = {
      geocodeAddress: vi.fn(async (address: string) => ({
        lat: address.includes('Pickup') ? 44.427 : 44.43,
        lng: address.includes('Pickup') ? 26.103 : 26.11,
      })),
      estimateRoute: vi.fn(async () => ({
        distanceKm: 7.2,
        durationMin: 18,
        etaMin: 18,
      })),
    };
    const useCase = createCreateRideUseCase({
      rideWriter,
      driverRepository,
      tariffZoneRepository,
      pricingQuoteService,
      mapService,
    });

    const result = await useCase.execute({
      pickupAddress: 'Pickup point',
      dropoffAddress: 'Dropoff point',
      dispatcherId: 'dispatcher-1',
      notes: 'Queue until a driver is free',
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      throw new Error('Expected pending ride creation to succeed');
    }

    expect(result.value.status).toBe('PENDING');
    expect(result.value.driverId).toBeUndefined();
    expect(result.value.assignedAt).toBeUndefined();
    expect(rideWriter.createRide).toHaveBeenCalledTimes(1);
    expect(rideWriter.updateRide).not.toHaveBeenCalled();
  });

  it('can prefer a nearby driver already checked into an active shift', async () => {
    const rideWriter: RideWriteTransactionPort = {
      createRide: vi.fn(async (payload, events = []) => ({
        id: payload.id ?? events[0]?.payload.rideId ?? 'ride-2',
        ...payload,
        zoneName: 'Centru',
        createdAt: new Date().toISOString(),
      })),
      updateRide: vi.fn(),
    };
    const driverRepository: DriverRepositoryPort = {
      findAvailableForAllocation: vi.fn(async () => [
        {
          id: 'driver-closest',
          fullName: 'Andrei Pop',
          phone: '0722000111',
          cnp: '',
          address: '',
          licenseNumber: 'B4455667',
          licenseCategory: 'B',
          licenseExpiry: '2027-06-15',
          ratingAvg: 4.7,
          totalRides: 100,
          totalKm: 1000,
          status: 'DISPONIBIL',
          currentVehicleId: 'vehicle-11',
          currentVehiclePlate: 'B-111-TAX',
          hiredAt: '2021-03-01',
          currentLat: 44.4272,
          currentLng: 26.1032,
          lastSeenAt: new Date().toISOString(),
        },
        {
          id: 'driver-active-shift',
          fullName: 'Radu Ilie',
          phone: '0722000112',
          cnp: '',
          address: '',
          licenseNumber: 'B4455668',
          licenseCategory: 'B',
          licenseExpiry: '2027-06-15',
          ratingAvg: 4.9,
          totalRides: 100,
          totalKm: 1000,
          status: 'DISPONIBIL',
          currentVehicleId: 'vehicle-12',
          currentVehiclePlate: 'B-112-TAX',
          hiredAt: '2021-03-01',
          currentLat: 44.4286,
          currentLng: 26.1042,
          lastSeenAt: new Date().toISOString(),
        },
      ]),
      findActiveShiftDriverIds: vi.fn(async () => ['driver-active-shift']),
      findById: vi.fn(),
    };
    const tariffZoneRepository: TariffZoneRepositoryPort = {
      findById: vi.fn(),
      findContainingCoordinates: vi.fn(async () => null),
      findByName: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
      findDefault: vi.fn(async () => ({
        id: 'zone-centru',
        name: 'Centru',
        description: '',
        polygon: [],
        baseFare: 8,
        pricePerKm: 4.2,
        pricePerMin: 0.45,
        nightMultiplier: 1.3,
        weekendMultiplier: 1.2,
        priority: 10,
        isDefault: true,
        isActive: true,
      })),
    };
    const pricingQuoteService: PricingQuotePort = {
      quote: vi.fn(async () =>
        ok({
          amount: 38.24,
          priceBeforeDiscount: 38.24,
          promoDiscount: 0,
          pricingRuleSnapshot: [],
        })
      ),
      markPromoCodeUsed: vi.fn(async () => undefined),
    };
    const mapService: MapServicePort = {
      geocodeAddress: vi.fn(async (address: string) => ({
        lat: address.includes('Pickup') ? 44.427 : 44.43,
        lng: address.includes('Pickup') ? 26.103 : 26.11,
      })),
      estimateRoute: vi.fn(async () => ({
        distanceKm: 7.2,
        durationMin: 18,
        etaMin: 18,
      })),
    };
    const useCase = createCreateRideUseCase({
      rideWriter,
      driverRepository,
      tariffZoneRepository,
      pricingQuoteService,
      mapService,
    });

    const result = await useCase.execute({
      pickupAddress: 'Pickup point',
      dropoffAddress: 'Dropoff point',
      dispatcherId: 'dispatcher-1',
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      throw new Error('Expected active shift assignment to succeed');
    }

    expect(result.value.driverId).toBe('driver-active-shift');
    expect(rideWriter.createRide).toHaveBeenCalledWith(
      expect.objectContaining({
        driverId: 'driver-active-shift',
        vehicleId: 'vehicle-12',
        status: 'ASSIGNED',
      }),
      expect.any(Array)
    );
  });
});

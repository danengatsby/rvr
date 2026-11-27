import { describe, expect, it } from 'vitest';
import { RideEntity } from '@/modules/rides/domain/entities/ride.entity';

const createRideRecord = () => ({
  id: 'ride-1',
  pickupAddress: 'Pickup point',
  dropoffAddress: 'Dropoff point',
  pickupLat: 47.1585,
  pickupLng: 27.6014,
  dropoffLat: 47.1667,
  dropoffLng: 27.5833,
  distanceKm: 4.2,
  durationMin: 11,
  price: 24.5,
  status: 'ASSIGNED' as const,
  driverId: 'driver-1',
  vehicleId: 'vehicle-1',
  createdAt: new Date('2026-03-22T10:00:00.000Z').toISOString(),
  assignedAt: new Date('2026-03-22T10:01:00.000Z').toISOString(),
});

describe('RideEntity', () => {
  it('resets assignedAt when a ride is reassigned', () => {
    const record = createRideRecord();
    const rideEntity = RideEntity.rehydrate(record);

    const result = rideEntity.assign('driver-2', 'vehicle-2');

    expect(result.ok).toBe(true);
    expect(rideEntity.toPersistencePayload().driverId).toBe('driver-2');
    expect(rideEntity.toPersistencePayload().vehicleId).toBe('vehicle-2');
    expect(rideEntity.toPersistencePayload().assignedAt).not.toBe(record.assignedAt);
    expect(rideEntity.pullDomainEvents()).toEqual([
      expect.objectContaining({
        type: 'ride.reassigned',
        payload: expect.objectContaining({
          rideId: 'ride-1',
          previousDriverId: 'driver-1',
          newDriverId: 'driver-2',
        }),
      }),
      expect.objectContaining({
        type: 'ride.assignment-requested',
        payload: expect.objectContaining({
          rideId: 'ride-1',
          driverId: 'driver-2',
          previousDriverId: 'driver-1',
        }),
      }),
      expect.objectContaining({
        type: 'ride.assigned',
        payload: expect.objectContaining({
          rideId: 'ride-1',
          driverId: 'driver-2',
          vehicleId: 'vehicle-2',
        }),
      }),
    ]);
  });

  it('emits a dedicated en route domain event when the driver accepts the ride', () => {
    const rideEntity = RideEntity.rehydrate(createRideRecord());

    const result = rideEntity.transitionTo('DRIVER_ON_WAY');

    expect(result.ok).toBe(true);
    expect(rideEntity.pullDomainEvents()).toEqual([
      expect.objectContaining({
        type: 'ride.en_route',
        payload: expect.objectContaining({
          rideId: 'ride-1',
          driverId: 'driver-1',
          vehicleId: 'vehicle-1',
        }),
      }),
    ]);
  });
});

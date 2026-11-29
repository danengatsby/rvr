import { afterEach, describe, expect, it, vi } from 'vitest';

const { findByUserId, findById, update, syncRideTracking, emitUpdated } = vi.hoisted(() => ({
  findByUserId: vi.fn(),
  findById: vi.fn(),
  update: vi.fn(),
  syncRideTracking: vi.fn(),
  emitUpdated: vi.fn(),
}));

vi.mock('@/repositories/drivers.repository', () => ({
  driversRepository: { findByUserId },
}));

vi.mock('@/repositories/rides.repository', () => ({
  ridesRepository: { findById, update },
}));

vi.mock('@/modules/tracking/tracking.service', () => ({
  trackingService: { syncRideTracking },
}));

vi.mock('@/websocket/ride.gateway', () => ({
  rideGateway: { emitUpdated },
}));

import { driverAppService } from '@/modules/driver-app/driver-app.service';

const driver = { id: 'driver-1', userId: 'user-1' };
const rideOnTheWay = { id: 'ride-1', driverId: 'driver-1', status: 'DRIVER_ON_WAY' };

describe('driverAppService.markArrived', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('records the arrival time and broadcasts the updated ride', async () => {
    findByUserId.mockResolvedValue(driver);
    findById.mockResolvedValue(rideOnTheWay);
    update.mockImplementation(async (_id: string, payload: { arrivedAt: string }) => ({
      ...rideOnTheWay,
      arrivedAt: payload.arrivedAt,
    }));

    const ride = await driverAppService.markArrived('user-1', 'ride-1');

    expect(update).toHaveBeenCalledWith('ride-1', { arrivedAt: expect.any(String) });
    expect(ride.arrivedAt).toEqual(expect.any(String));
    expect(syncRideTracking).toHaveBeenCalledWith(ride);
    expect(emitUpdated).toHaveBeenCalledWith(ride);
  });

  it('keeps the first arrival time when pressed again', async () => {
    const alreadyArrived = { ...rideOnTheWay, arrivedAt: '2026-11-29T12:00:00.000Z' };
    findByUserId.mockResolvedValue(driver);
    findById.mockResolvedValue(alreadyArrived);

    await expect(driverAppService.markArrived('user-1', 'ride-1')).resolves.toBe(alreadyArrived);
    expect(update).not.toHaveBeenCalled();
    expect(emitUpdated).not.toHaveBeenCalled();
  });

  it.each(['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'])('rejects arrival while the ride is %s', async (status) => {
    findByUserId.mockResolvedValue(driver);
    findById.mockResolvedValue({ ...rideOnTheWay, status });

    await expect(driverAppService.markArrived('user-1', 'ride-1')).rejects.toMatchObject({
      code: 'DRIVER_RIDE_ARRIVE_CONFLICT',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects rides assigned to another driver', async () => {
    findByUserId.mockResolvedValue(driver);
    findById.mockResolvedValue({ ...rideOnTheWay, driverId: 'driver-2' });

    await expect(driverAppService.markArrived('user-1', 'ride-1')).rejects.toMatchObject({
      code: 'DRIVER_RIDE_FORBIDDEN',
    });
    expect(update).not.toHaveBeenCalled();
  });
});

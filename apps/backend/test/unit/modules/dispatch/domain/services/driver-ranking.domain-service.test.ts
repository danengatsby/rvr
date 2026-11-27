import { afterEach, describe, expect, it, vi } from 'vitest';
import { rankDriversForDispatch } from '@/modules/dispatch/domain/services/driver-ranking.domain-service';
import { Coordinates } from '@/modules/rides/domain/value-objects/coordinates.vo';
import { mapsService } from '@/services/maps.service';

describe('rankDriversForDispatch', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('awaits ETA estimation before preferring an active-shift driver when proximity is similar', async () => {
    const pickup = Coordinates.create(44.427, 26.103);

    if (!pickup.ok) {
      throw pickup.error;
    }

    const estimateRouteSpy = vi.spyOn(mapsService, 'estimateRoute');

    estimateRouteSpy
      .mockImplementationOnce(async () => {
        await Promise.resolve();

        return {
          distanceKm: 0.4,
          durationMin: 2,
          etaMin: 2,
        };
      })
      .mockImplementationOnce(async () => {
        await Promise.resolve();

        return {
          distanceKm: 0.5,
          durationMin: 3,
          etaMin: 3,
        };
      });

    const rankedDrivers = await rankDriversForDispatch(
      pickup.value,
      [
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
      ],
      new Set(['driver-active-shift'])
    );

    expect(estimateRouteSpy).toHaveBeenCalledTimes(2);
    expect(estimateRouteSpy).toHaveBeenNthCalledWith(1, { lat: 44.4272, lng: 26.1032 }, { lat: 44.427, lng: 26.103 });
    expect(estimateRouteSpy).toHaveBeenNthCalledWith(2, { lat: 44.4286, lng: 26.1042 }, { lat: 44.427, lng: 26.103 });
    expect(rankedDrivers[0]?.driver.id).toBe('driver-active-shift');
    expect(rankedDrivers[0]?.hasActiveShift).toBe(true);
    expect(rankedDrivers[0]?.score.activeShift).toBeGreaterThan(0);
    expect(rankedDrivers[0]?.score.etaMin).toBe(3);
  });
});

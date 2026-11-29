import { describe, expect, it } from 'vitest';
import { buildClientRideMessage } from '@/modules/client/client-ride-notifications';

const ride = { id: 'ride-1', driverName: 'Mihai Popescu', vehiclePlate: 'IS 12 TAX', price: 32.5 } as never;

describe('buildClientRideMessage', () => {
  it('names the driver and the plate so the client finds the car', () => {
    expect(buildClientRideMessage(ride, 'driver-arrived')).toEqual({
      tag: 'ride:ride-1',
      data: { rideId: 'ride-1', event: 'driver-arrived' },
      title: 'Șoferul a ajuns',
      body: 'Mihai Popescu (IS 12 TAX) te așteaptă la punctul de ridicare.',
    });
  });

  it('shows the total in Romanian format when the ride ends', () => {
    expect(buildClientRideMessage(ride, 'completed').body).toBe('Total: 32,50 RON. Spune-ne cum a fost cursa.');
  });

  it('uses one tag per ride so updates replace each other', () => {
    expect(buildClientRideMessage(ride, 'driver-on-the-way').tag).toBe(buildClientRideMessage(ride, 'cancelled').tag);
  });
});

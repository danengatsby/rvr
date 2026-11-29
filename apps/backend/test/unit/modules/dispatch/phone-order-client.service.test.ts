import { afterEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  client: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  clientSavedAddress: { findMany: vi.fn() },
  ride: { findMany: vi.fn() },
}));

vi.mock('@/config/database', () => ({ prisma: db }));

import { phoneOrderClientService } from '@/modules/dispatch/application/services/phone-order-client.service';

describe('phoneOrderClientService', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('looks callers up by the normalized number', async () => {
    db.client.findFirst.mockResolvedValue(null);

    await expect(phoneOrderClientService.lookup('0712 345 678')).resolves.toEqual({
      phone: '+40712345678',
      client: null,
      recentPlaces: [],
    });
    expect(db.client.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { phone: '+40712345678' } }));
  });

  it('lists saved addresses first, then distinct ride addresses', async () => {
    db.client.findFirst.mockResolvedValue({ id: 'client-1', phone: '+40712345678', name: 'Ioana' });
    db.clientSavedAddress.findMany.mockResolvedValue([{ label: 'Acasă', address: 'Str. Lăpușneanu 10, Iași', lat: 47.17, lng: 27.57 }]);
    db.ride.findMany.mockResolvedValue([
      { pickupAddress: 'str. lăpușneanu 10, iași', pickupLat: null, pickupLng: null, dropoffAddress: 'Aeroport Iași', dropoffLat: 47.18, dropoffLng: 27.62 },
      { pickupAddress: 'Palas Mall', pickupLat: null, pickupLng: null, dropoffAddress: 'Aeroport Iași', dropoffLat: null, dropoffLng: null },
    ]);

    const result = await phoneOrderClientService.lookup('+40712345678');

    expect(result.client).toEqual({ id: 'client-1', phone: '+40712345678', name: 'Ioana' });
    expect(result.recentPlaces.map((place) => place.address)).toEqual([
      'Str. Lăpușneanu 10, Iași',
      'Aeroport Iași',
      'Palas Mall',
    ]);
    expect(result.recentPlaces[0]).toMatchObject({ label: 'Acasă', lat: 47.17, lng: 27.57 });
  });

  it('creates the client on their first phone order', async () => {
    db.client.findFirst.mockResolvedValue(null);
    db.client.create.mockResolvedValue({ id: 'client-new' });

    await expect(phoneOrderClientService.findOrCreateClientId('0712345678', 'Ion', 'org-1')).resolves.toBe('client-new');
    expect(db.client.create).toHaveBeenCalledWith({
      data: { phone: '+40712345678', name: 'Ion', organizationId: 'org-1' },
      select: { id: true },
    });
  });

  it("only fills in a missing name, never overwrites the client's own", async () => {
    db.client.findFirst.mockResolvedValue({ id: 'client-1', name: 'Ioana Marin' });

    await phoneOrderClientService.findOrCreateClientId('0712345678', 'Ioana', 'org-1');
    expect(db.client.update).not.toHaveBeenCalled();

    db.client.findFirst.mockResolvedValue({ id: 'client-2', name: null });
    await phoneOrderClientService.findOrCreateClientId('0722222222', 'Mihai', 'org-1');
    expect(db.client.update).toHaveBeenCalledWith({ where: { id: 'client-2' }, data: { name: 'Mihai' } });
  });
});

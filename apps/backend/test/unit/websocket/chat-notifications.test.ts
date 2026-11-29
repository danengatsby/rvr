import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findOrganization: vi.fn(),
  findRide: vi.fn(),
  findDriver: vi.fn(),
  createForUser: vi.fn(),
  createForOperationalUsers: vi.fn(),
  emitCreatedNotifications: vi.fn(),
}));

vi.mock('@/prisma/client', () => ({
  prismaBaseClient: { organization: { findUnique: mocks.findOrganization } },
}));

vi.mock('@/config/database', () => ({ prisma: {} }));

vi.mock('@/repositories/rides.repository', () => ({
  ridesRepository: { findByIdForOrganization: mocks.findRide },
}));

vi.mock('@/repositories/drivers.repository', () => ({
  driversRepository: { findById: mocks.findDriver },
}));

vi.mock('@/services/notifications.service', () => ({
  notificationsService: {
    createForUser: mocks.createForUser,
    createForOperationalUsers: mocks.createForOperationalUsers,
    emitCreatedNotifications: mocks.emitCreatedNotifications,
  },
}));

import { getTenantContext } from '@/middleware/tenant.middleware';
import { notifyChatRecipients } from '@/websocket/handlers/chat-notifications';

const organization = { id: 'org-1', plan: 'PRO', slug: 'city-cab' };
const ride = { id: 'ride-1', driverId: 'driver-1', status: 'DRIVER_ON_WAY' };

describe('notifyChatRecipients', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('notifies the ride driver when a dispatcher writes', async () => {
    mocks.findOrganization.mockResolvedValue(organization);
    mocks.findRide.mockResolvedValue(ride);
    mocks.findDriver.mockResolvedValue({ id: 'driver-1', userId: 'driver-user-1' });
    mocks.createForUser.mockResolvedValue([{ id: 'n-1' }]);

    await notifyChatRecipients({
      rideId: 'ride-1',
      sender: { id: 'dispatcher-1', email: 'd@x.ro', role: 'DISPATCHER', organizationId: 'org-1' },
      senderName: 'Ana',
      content: 'Clientul așteaptă la intrarea B.',
    });

    expect(mocks.findRide).toHaveBeenCalledWith('ride-1', 'org-1');
    expect(mocks.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'driver-user-1',
        type: 'chat.message',
        title: 'Mesaj de la dispecerat',
        body: 'Clientul așteaptă la intrarea B.',
        data: { rideId: 'ride-1' },
      }),
      expect.anything()
    );
    expect(mocks.createForOperationalUsers).not.toHaveBeenCalled();
    expect(mocks.emitCreatedNotifications).toHaveBeenCalledWith([{ id: 'n-1' }]);
  });

  it("notifies the sender's organization dispatchers when the driver writes", async () => {
    mocks.findOrganization.mockResolvedValue(organization);
    mocks.findRide.mockResolvedValue(ride);
    let tenantDuringLookup: unknown;
    mocks.createForOperationalUsers.mockImplementation(async () => {
      tenantDuringLookup = getTenantContext();
      return [{ id: 'n-2' }];
    });

    await notifyChatRecipients({
      rideId: 'ride-1',
      sender: { id: 'driver-user-1', email: 's@x.ro', role: 'DRIVER', organizationId: 'org-1' },
      senderName: 'Mihai',
      content: 'Am ajuns, nu răspunde la telefon.',
    });

    // Socket handlers have no request tenant; without this the lookup would span all organizations.
    expect(tenantDuringLookup).toEqual({ organizationId: 'org-1', plan: 'PRO', slug: 'city-cab' });
    expect(mocks.createForOperationalUsers).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Mesaj de la Mihai', type: 'chat.message' }),
      expect.anything()
    );
    expect(mocks.createForUser).not.toHaveBeenCalled();
  });

  it('shortens long messages in the notification preview', async () => {
    mocks.findOrganization.mockResolvedValue(organization);
    mocks.findRide.mockResolvedValue(ride);
    mocks.findDriver.mockResolvedValue({ id: 'driver-1', userId: 'driver-user-1' });
    mocks.createForUser.mockResolvedValue([]);

    await notifyChatRecipients({
      rideId: 'ride-1',
      sender: { id: 'dispatcher-1', email: 'd@x.ro', role: 'DISPATCHER', organizationId: 'org-1' },
      senderName: 'Ana',
      content: 'x'.repeat(300),
    });

    const body = mocks.createForUser.mock.calls[0]?.[0].body as string;
    expect(body).toHaveLength(120);
    expect(body.endsWith('…')).toBe(true);
  });

  it('does nothing for a ride outside the organization', async () => {
    mocks.findOrganization.mockResolvedValue(organization);
    mocks.findRide.mockResolvedValue(null);

    await notifyChatRecipients({
      rideId: 'ride-x',
      sender: { id: 'dispatcher-1', email: 'd@x.ro', role: 'DISPATCHER', organizationId: 'org-1' },
      senderName: 'Ana',
      content: 'test',
    });

    expect(mocks.createForUser).not.toHaveBeenCalled();
    expect(mocks.createForOperationalUsers).not.toHaveBeenCalled();
    expect(mocks.emitCreatedNotifications).not.toHaveBeenCalled();
  });
});

import { normalizePhoneNumber, type DispatchClientLookup } from '@taxi/shared';
import { prisma } from '@/config/database';

const MAX_RECENT_PLACES = 8;
const RECENT_RIDES_SCANNED = 15;

const toOptionalNumber = (value: unknown) => (value === null || value === undefined ? undefined : Number(value));

/**
 * Phone orders: finds the caller by phone number so the dispatcher sees their name and usual
 * addresses, and links the ride to them so the driver can call back. Queries run in the
 * request's tenant context, so lookups stay within the dispatcher's organization.
 */
export const phoneOrderClientService = {
  async lookup(phoneInput: string): Promise<DispatchClientLookup> {
    const phone = normalizePhoneNumber(phoneInput);
    const client = await prisma.client.findFirst({
      where: { phone },
      select: { id: true, phone: true, name: true },
    });

    if (!client) {
      return { phone, client: null, recentPlaces: [] };
    }

    const [savedAddresses, rides] = await Promise.all([
      prisma.clientSavedAddress.findMany({
        where: { clientId: client.id },
        orderBy: { lastUsedAt: 'desc' },
        take: MAX_RECENT_PLACES,
      }),
      prisma.ride.findMany({
        where: { clientId: client.id },
        orderBy: { createdAt: 'desc' },
        take: RECENT_RIDES_SCANNED,
        select: {
          pickupAddress: true,
          pickupLat: true,
          pickupLng: true,
          dropoffAddress: true,
          dropoffLat: true,
          dropoffLng: true,
        },
      }),
    ]);

    const recentPlaces: DispatchClientLookup['recentPlaces'] = [];
    const seen = new Set<string>();
    const addPlace = (place: DispatchClientLookup['recentPlaces'][number]) => {
      const key = place.address.trim().toLowerCase();

      if (!key || seen.has(key) || recentPlaces.length >= MAX_RECENT_PLACES) {
        return;
      }

      seen.add(key);
      recentPlaces.push(place);
    };

    savedAddresses.forEach((saved) =>
      addPlace({ label: saved.label, address: saved.address, lat: toOptionalNumber(saved.lat), lng: toOptionalNumber(saved.lng) })
    );
    rides.forEach((ride) => {
      addPlace({ address: ride.pickupAddress, lat: toOptionalNumber(ride.pickupLat), lng: toOptionalNumber(ride.pickupLng) });
      addPlace({ address: ride.dropoffAddress, lat: toOptionalNumber(ride.dropoffLat), lng: toOptionalNumber(ride.dropoffLng) });
    });

    return {
      phone,
      client: { id: client.id, phone: client.phone, name: client.name ?? undefined },
      recentPlaces,
    };
  },

  /** Returns the caller's client id, creating the client on their first phone order. */
  async findOrCreateClientId(phoneInput: string, name: string | undefined, organizationId: string) {
    const phone = normalizePhoneNumber(phoneInput);
    const existing = await prisma.client.findFirst({
      where: { phone },
      select: { id: true, name: true },
    });

    if (existing) {
      // A name the client set themselves wins; the dispatcher only fills in a missing one.
      if (name && !existing.name) {
        await prisma.client.update({ where: { id: existing.id }, data: { name } });
      }

      return existing.id;
    }

    const created = await prisma.client.create({
      data: { phone, name: name ?? null, organizationId },
      select: { id: true },
    });

    return created.id;
  },
};

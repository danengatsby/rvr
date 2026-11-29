/**
 * Sample data for one organization, so the platform can be tried out with realistic content.
 *
 *   npx tsx --env-file=.env prisma/sample-data.ts --org city            # add
 *   npx tsx --env-file=.env prisma/sample-data.ts --org city --remove   # remove what was added
 *
 * Only adds rows; it never updates or deletes the organization's own data. Everything it creates
 * is recognizable for --remove: users @rvr-sample.test, driver/client phones +400000001xx/2xx,
 * vehicle VINs starting with RVRSAMPLE. Phone numbers are deliberately undialable.
 * Tariff zones are created only when the organization has none, and are kept by --remove,
 * because pricing needs them.
 */
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PaymentMethod, PrismaClient, RideCancelReason, VehicleCategory } from '@prisma/client';

const prisma = new PrismaClient();

const SAMPLE_EMAIL_DOMAIN = 'rvr-sample.test';
const DRIVER_PHONE_PREFIX = '+400000001';
const CLIENT_PHONE_PREFIX = '+400000002';
const VIN_PREFIX = 'RVRSAMPLE';
const DAYS_OF_HISTORY = 30;

// Deterministic pseudo-random numbers, so re-running on a fresh organization gives the same data.
const createRandom = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const random = createRandom(20261129);
const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
const between = (min: number, max: number) => min + random() * (max - min);
const roundTo = (value: number, decimals = 2) => Number(value.toFixed(decimals));
const pickWeighted = <T>(items: ReadonlyArray<readonly [T, number]>) => {
  const total = items.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;

  for (const [item, weight] of items) {
    roll -= weight;
    if (roll <= 0) return item;
  }

  return items[items.length - 1][0];
};

const PLACES = [
  { address: 'Piața Unirii, Iași', lat: 47.1662, lng: 27.5798 },
  { address: 'Palas Mall, Strada Palas 7A, Iași', lat: 47.155, lng: 27.588 },
  { address: 'Gara Iași, Strada Gării 1, Iași', lat: 47.1655, lng: 27.5703 },
  { address: 'Aeroportul Internațional Iași, Strada Moara de Vânt 34', lat: 47.1785, lng: 27.6206 },
  { address: 'Universitatea Alexandru Ioan Cuza, Bd. Carol I 11, Iași', lat: 47.1743, lng: 27.5717 },
  { address: 'Spitalul Sf. Spiridon, Bd. Independenței 1, Iași', lat: 47.168, lng: 27.585 },
  { address: 'Iulius Mall, Bd. Tudor Vladimirescu, Iași', lat: 47.1556, lng: 27.6038 },
  { address: 'Podu Roș, Iași', lat: 47.1546, lng: 27.5927 },
  { address: 'Parcul Copou, Bd. Carol I, Iași', lat: 47.1796, lng: 27.5689 },
  { address: 'Strada Vasile Lupu 78, Tătărași, Iași', lat: 47.1637, lng: 27.6053 },
  { address: 'Bd. Nicolina 25, Iași', lat: 47.1407, lng: 27.5838 },
  { address: 'Bd. Dacia 40, Iași', lat: 47.1588, lng: 27.5476 },
  { address: 'Șos. Păcurari 120, Iași', lat: 47.17, lng: 27.5487 },
  { address: 'Kaufland Alexandru cel Bun, Iași', lat: 47.1557, lng: 27.5568 },
  { address: 'Bucium, Șos. Bucium 30, Iași', lat: 47.1323, lng: 27.6216 },
] as const;

const ZONES = [
  {
    name: 'Centru',
    description: 'Zona centrală, Palas și Podu Roș din municipiul Iași',
    polygon: [
      { lat: 47.1505, lng: 27.5695 },
      { lat: 47.1505, lng: 27.6125 },
      { lat: 47.1735, lng: 27.6125 },
      { lat: 47.1735, lng: 27.5695 },
    ],
    baseFare: 8,
    pricePerKm: 4.2,
    pricePerMin: 0.45,
    nightMultiplier: 1.3,
    weekendMultiplier: 1.2,
    priority: 10,
    isDefault: true,
  },
  {
    name: 'Nord',
    description: 'Zona Copou, aeroport și nordul municipiului Iași',
    polygon: [
      { lat: 47.166, lng: 27.55 },
      { lat: 47.166, lng: 27.6475 },
      { lat: 47.214, lng: 27.6475 },
      { lat: 47.214, lng: 27.55 },
    ],
    baseFare: 10,
    pricePerKm: 5.4,
    pricePerMin: 0.55,
    nightMultiplier: 1.35,
    weekendMultiplier: 1.25,
    priority: 20,
    isDefault: false,
  },
] as const;

const VEHICLES = [
  { plateNumber: 'IS-901-RVR', brand: 'Dacia', model: 'Logan', year: 2022, color: 'Alb', category: VehicleCategory.SEDAN },
  { plateNumber: 'IS-902-RVR', brand: 'Skoda', model: 'Octavia', year: 2021, color: 'Gri', category: VehicleCategory.SEDAN },
  { plateNumber: 'IS-903-RVR', brand: 'Toyota', model: 'Corolla Hybrid', year: 2023, color: 'Alb', category: VehicleCategory.SEDAN },
  { plateNumber: 'IS-904-RVR', brand: 'Dacia', model: 'Jogger', year: 2023, color: 'Negru', category: VehicleCategory.VAN },
  { plateNumber: 'IS-905-RVR', brand: 'Volkswagen', model: 'Passat', year: 2020, color: 'Albastru', category: VehicleCategory.PREMIUM },
  { plateNumber: 'IS-906-RVR', brand: 'Toyota', model: 'Prius', year: 2021, color: 'Argintiu', category: VehicleCategory.ELECTRIC },
] as const;

const DRIVERS = [
  { fullName: 'Mihai Popescu', email: 'mihai', address: 'Șos. Păcurari 15, Iași' },
  { fullName: 'Andreea Ionescu', email: 'andreea', address: 'Str. Sărărie 42, Iași' },
  { fullName: 'Vasile Ciobanu', email: 'vasile', address: 'Bd. Dacia 12, Iași' },
  { fullName: 'Elena Rusu', email: 'elena', address: 'Str. Vasile Lupu 33, Iași' },
  { fullName: 'Cristian Moraru', email: 'cristian', address: 'Bd. Nicolina 8, Iași' },
  { fullName: 'Ioana Lungu', email: 'ioana', address: 'Str. Bucium 51, Iași' },
] as const;

const CLIENTS = [
  'Maria Popa',
  'Ion Stan',
  'Ana Matei',
  'George Tudor',
  'Raluca Dinu',
  'Florin Barbu',
  'Diana Neagu',
  'Adrian Stoica',
  'Simona Croitoru',
  'Lucian Avram',
  'Oana Marin',
  'Paul Ene',
] as const;

const RATING_COMMENTS = {
  5: ['Șofer foarte amabil, mașina curată.', 'A ajuns repede, mulțumesc!', 'Totul perfect.', ''],
  4: ['Bine, puțină întârziere la preluare.', 'OK, recomand.', ''],
  3: ['A ales un traseu mai lung.', 'Mașina putea fi mai curată.'],
  2: ['Șoferul a vorbit la telefon tot drumul.'],
  1: ['Am așteptat foarte mult.'],
} as const;

const NOTES = ['Sunt la intrarea B.', 'Am un bagaj mare.', 'Vă rog sunați când ajungeți.', 'Scaun pentru copil, vă rog.'];

const generatePassword = () => {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 14 }, () => alphabet[randomInt(alphabet.length)]).join('');
};

const inPolygon = (lat: number, lng: number, polygon: ReadonlyArray<{ lat: number; lng: number }>) => {
  const lats = polygon.map((point) => point.lat);
  const lngs = polygon.map((point) => point.lng);
  return lat >= Math.min(...lats) && lat <= Math.max(...lats) && lng >= Math.min(...lngs) && lng <= Math.max(...lngs);
};

const distanceKm = (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => {
  const rad = (value: number) => (value * Math.PI) / 180;
  const dLat = rad(to.lat - from.lat);
  const dLng = rad(to.lng - from.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);

const parseArgs = () => {
  const args = process.argv.slice(2);
  const orgIndex = args.indexOf('--org');
  const slug = orgIndex >= 0 ? args[orgIndex + 1] : undefined;

  if (!slug) {
    throw new Error('Usage: sample-data.ts --org <organization-slug> [--remove]');
  }

  return { slug, remove: args.includes('--remove') };
};

const sampleFilters = (organizationId: string) => ({
  users: { organizationId, email: { endsWith: `@${SAMPLE_EMAIL_DOMAIN}` } },
  drivers: { organizationId, phone: { startsWith: DRIVER_PHONE_PREFIX } },
  clients: { organizationId, phone: { startsWith: CLIENT_PHONE_PREFIX } },
  vehicles: { organizationId, vin: { startsWith: VIN_PREFIX } },
});

const removeSampleData = async (organizationId: string) => {
  const filters = sampleFilters(organizationId);

  await prisma.$transaction(async (tx) => {
    const [drivers, clients] = await Promise.all([
      tx.driver.findMany({ where: filters.drivers, select: { id: true } }),
      tx.client.findMany({ where: filters.clients, select: { id: true } }),
    ]);
    const sampleUsers = await tx.user.findMany({ where: filters.users, select: { id: true } });
    const rideFilter = {
      organizationId,
      OR: [
        { driverId: { in: drivers.map((d) => d.id) } },
        { clientId: { in: clients.map((c) => c.id) } },
        { dispatcherId: { in: sampleUsers.map((u) => u.id) } },
      ],
    };
    const rides = await tx.ride.findMany({ where: rideFilter, select: { id: true } });
    const rideIds = rides.map((ride) => ride.id);

    await tx.rideRating.deleteMany({ where: { rideId: { in: rideIds } } });
    await tx.payment.deleteMany({ where: { rideId: { in: rideIds } } });
    await tx.chatMessage.deleteMany({ where: { rideId: { in: rideIds } } });
    await tx.ride.deleteMany({ where: { id: { in: rideIds } } });
    await tx.driverLocation.deleteMany({ where: { driverId: { in: drivers.map((d) => d.id) } } });
    await tx.driver.deleteMany({ where: filters.drivers });
    await tx.client.deleteMany({ where: filters.clients });
    await tx.user.deleteMany({ where: filters.users });
    await tx.vehicle.deleteMany({ where: filters.vehicles });

    console.log(`Removed ${rideIds.length} rides, ${drivers.length} drivers, ${clients.length} clients and their accounts.`);
  });
};

const addSampleData = async (organizationId: string) => {
  const filters = sampleFilters(organizationId);

  if (await prisma.user.count({ where: filters.users })) {
    throw new Error('This organization already has sample data. Run with --remove first to recreate it.');
  }

  const admin = await prisma.user.findFirst({
    where: { organizationId, role: { in: ['ORG_ADMIN', 'ADMIN'] } },
    select: { id: true },
  });
  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date();

  const summary = await prisma.$transaction(
    async (tx) => {
      // Tariff zones: pricing fails without one, so they are created only if missing.
      let zones = await tx.tariffZone.findMany({ where: { organizationId, isActive: true } });
      const createdZones = zones.length === 0;

      if (createdZones) {
        zones = await Promise.all(
          ZONES.map((zone) => tx.tariffZone.create({ data: { ...zone, polygon: zone.polygon, isActive: true, organizationId } }))
        );
      }

      const zoneFor = (point: { lat: number; lng: number }) =>
        [...zones]
          .sort((left, right) => right.priority - left.priority)
          .find((zone) => inPolygon(point.lat, point.lng, zone.polygon as Array<{ lat: number; lng: number }>)) ??
        zones.find((zone) => zone.isDefault) ??
        zones[0];

      const dispatcher = await tx.user.create({
        data: { email: `dispecer@${SAMPLE_EMAIL_DOMAIN}`, passwordHash, role: 'DISPATCHER', organizationId },
      });

      const vehicles = await Promise.all(
        VEHICLES.map((vehicle, index) =>
          tx.vehicle.create({
            data: {
              ...vehicle,
              vin: `${VIN_PREFIX}${String(index + 1).padStart(8, '0')}`,
              seats: vehicle.category === VehicleCategory.VAN ? 6 : 4,
              kmTotal: Math.round(between(40_000, 180_000)),
              // One car with an ITP about to expire, so document alerts have something to show.
              itpExpiry: addMinutes(now, (index === 1 ? 18 : 200 + index * 30) * 24 * 60),
              rcaExpiry: addMinutes(now, (120 + index * 20) * 24 * 60),
              revizieExpiry: addMinutes(now, (60 + index * 15) * 24 * 60),
              rovinietaExpiry: addMinutes(now, (90 + index * 25) * 24 * 60),
              status: 'ACTIV',
              organizationId,
            },
          })
        )
      );

      const drivers = [];
      for (const [index, driver] of DRIVERS.entries()) {
        const user = await tx.user.create({
          data: { email: `${driver.email}@${SAMPLE_EMAIL_DOMAIN}`, passwordHash, role: 'DRIVER', organizationId },
        });
        const home = pick(PLACES);
        drivers.push(
          await tx.driver.create({
            data: {
              userId: user.id,
              fullName: driver.fullName,
              phone: `${DRIVER_PHONE_PREFIX}${String(index + 1).padStart(2, '0')}`,
              address: driver.address,
              licenseNumber: `RVRSAMPLE${String(index + 1).padStart(2, '0')}`,
              licenseCategory: 'B',
              licenseExpiry: addMinutes(now, (400 + index * 90) * 24 * 60),
              // Offline: sample drivers must never receive real orders. Log in as one and go online to test.
              status: 'OFFLINE',
              onboardingStatus: 'APPROVED',
              onboardingStep: 4,
              activatedAt: addMinutes(now, -120 * 24 * 60),
              activatedBy: admin?.id ?? null,
              currentVehicleId: vehicles[index].id,
              hiredAt: addMinutes(now, -(200 + index * 60) * 24 * 60),
              lastLat: home.lat + between(-0.004, 0.004),
              lastLng: home.lng + between(-0.004, 0.004),
              lastSeenAt: addMinutes(now, -between(60, 600)),
              organizationId,
            },
          })
        );
      }

      const clients = [];
      for (const [index, name] of CLIENTS.entries()) {
        const home = PLACES[(index * 4) % PLACES.length];
        const work = PLACES[(index * 7 + 3) % PLACES.length];
        clients.push(
          await tx.client.create({
            data: {
              phone: `${CLIENT_PHONE_PREFIX}${String(index + 1).padStart(2, '0')}`,
              name,
              organizationId,
              savedAddresses:
                index < 8
                  ? {
                      create: [
                        { label: 'Acasă', address: home.address, lat: home.lat, lng: home.lng, organizationId },
                        { label: 'Serviciu', address: work.address, lat: work.lat, lng: work.lng, organizationId },
                      ],
                    }
                  : undefined,
            },
          })
        );
      }

      const driverStats = new Map(drivers.map((driver) => [driver.id, { rides: 0, km: 0, scores: [] as number[] }]));
      let rideCount = 0;
      let completedCount = 0;
      let revenue = 0;

      // Day 0 is today, limited to hours already past, so the dashboard has today's figures too.
      for (let day = DAYS_OF_HISTORY; day >= 0; day -= 1) {
        const ridesToday = Math.round(between(3, 8));

        for (let n = 0; n < ridesToday; n += 1) {
          const hour = pickWeighted([
            [7, 3], [8, 5], [9, 4], [11, 2], [13, 3], [15, 3], [17, 5], [18, 5], [19, 4], [21, 2], [23, 2], [2, 1],
          ] as const);
          const createdAt = new Date(now);
          createdAt.setDate(now.getDate() - day);
          createdAt.setHours(hour, Math.floor(between(0, 59)), Math.floor(between(0, 59)), 0);

          // Today's rides must have ended well before now.
          if (day === 0 && createdAt.getTime() > now.getTime() - 2 * 60 * 60_000) {
            continue;
          }

          const pickup = pick(PLACES);
          let dropoff = pick(PLACES);
          while (dropoff === pickup) dropoff = pick(PLACES);

          const km = roundTo(Math.max(1.5, distanceKm(pickup, dropoff) * 1.3 + between(0, 0.8)), 3);
          const minutes = Math.max(5, Math.round((km / 24) * 60 + between(0, 4)));
          const zone = zoneFor(pickup);
          const isNight = hour >= 22 || hour < 6;
          const isWeekend = createdAt.getDay() === 0 || createdAt.getDay() === 6;
          const multiplier = isNight ? Number(zone.nightMultiplier) : isWeekend ? Number(zone.weekendMultiplier) : 1;
          const price = roundTo(
            (Number(zone.baseFare) + km * Number(zone.pricePerKm) + minutes * Number(zone.pricePerMin)) * multiplier
          );

          const driverIndex = Math.floor(random() * drivers.length);
          const driver = drivers[driverIndex];
          const isPhoneOrder = random() < 0.3;
          // App orders always have a client; phone orders sometimes come from unknown callers.
          const client = !isPhoneOrder || random() < 0.7 ? pick(clients) : null;
          const paymentMethod = pickWeighted([[PaymentMethod.CASH, 65], [PaymentMethod.CARD, 35]] as const);
          const status = pickWeighted([['COMPLETED', 88], ['CANCELLED', 12]] as const);
          const assignedAt = addMinutes(createdAt, between(0.5, 3));
          const arrivedAt = addMinutes(assignedAt, between(3, 9));
          const startedAt = addMinutes(arrivedAt, between(0.5, 3));
          const completedAt = addMinutes(startedAt, minutes);
          const cancelReason =
            status === 'CANCELLED'
              ? pickWeighted([
                  [RideCancelReason.CLIENT_REQUEST, 6],
                  [RideCancelReason.NO_DRIVERS_AVAILABLE, 2],
                  [RideCancelReason.DISPATCHER_DECISION, 1],
                ] as const)
              : null;
          const hasDriver = status === 'COMPLETED' || cancelReason !== RideCancelReason.NO_DRIVERS_AVAILABLE;

          const ride = await tx.ride.create({
            data: {
              organizationId,
              clientId: client?.id ?? null,
              driverId: hasDriver ? driver.id : null,
              vehicleId: hasDriver ? driver.currentVehicleId : null,
              dispatcherId: isPhoneOrder ? dispatcher.id : null,
              pickupAddress: pickup.address,
              dropoffAddress: dropoff.address,
              pickupLat: pickup.lat,
              pickupLng: pickup.lng,
              dropoffLat: dropoff.lat,
              dropoffLng: dropoff.lng,
              distanceKm: km,
              durationMin: minutes,
              price,
              priceBeforeDiscount: price,
              tariffZoneId: zone.id,
              paymentMethod,
              status,
              notes: random() < 0.15 ? pick(NOTES) : null,
              createdAt,
              assignedAt: hasDriver ? assignedAt : null,
              arrivedAt: status === 'COMPLETED' ? arrivedAt : null,
              startedAt: status === 'COMPLETED' ? startedAt : null,
              completedAt: status === 'COMPLETED' ? completedAt : null,
              cancelReason,
              cancelledAt: status === 'CANCELLED' ? addMinutes(createdAt, between(1, 6)) : null,
            },
          });
          rideCount += 1;

          if (status !== 'COMPLETED') {
            continue;
          }

          completedCount += 1;
          revenue += price;
          const stats = driverStats.get(driver.id)!;
          stats.rides += 1;
          stats.km += km;

          await tx.payment.create({
            data: {
              rideId: ride.id,
              amount: price,
              method: paymentMethod,
              status: 'COMPLETED',
              paidAt: completedAt,
              createdAt: completedAt,
              organizationId,
            },
          });

          if (client && random() < 0.6) {
            const score = pickWeighted([[5, 60], [4, 25], [3, 10], [2, 3], [1, 2]] as const);
            stats.scores.push(score);
            const comment = pick(RATING_COMMENTS[score]);
            await tx.rideRating.create({
              data: {
                rideId: ride.id,
                driverId: driver.id,
                score,
                comment: comment || null,
                ratedBy: null, // client ratings are not tied to a staff user (as in the client app)
                createdAt: addMinutes(completedAt, between(1, 30)),
                organizationId,
              },
            });
          }
        }
      }

      for (const driver of drivers) {
        const stats = driverStats.get(driver.id)!;
        const ratingAvg = stats.scores.length
          ? stats.scores.reduce((sum, score) => sum + score, 0) / stats.scores.length
          : 5;
        await tx.driver.update({
          where: { id: driver.id },
          data: { totalRides: stats.rides, totalKm: roundTo(stats.km, 3), ratingAvg: roundTo(ratingAvg) },
        });
      }

      return { createdZones, rideCount, completedCount, revenue: roundTo(revenue) };
    },
    { timeout: 120_000, maxWait: 10_000 }
  );

  console.log(`Tariff zones: ${summary.createdZones ? 'created Centru and Nord' : 'kept the existing ones'}.`);
  console.log(
    `Added ${DRIVERS.length} drivers, ${VEHICLES.length} vehicles, ${CLIENTS.length} clients, ` +
      `${summary.rideCount} rides (${summary.completedCount} completed, ${summary.revenue} RON).`
  );
  console.log(`Accounts (same password for all): dispecer@${SAMPLE_EMAIL_DOMAIN}, ` +
    DRIVERS.map((driver) => `${driver.email}@${SAMPLE_EMAIL_DOMAIN}`).join(', '));
  console.log(`Password: ${password}`);
};

const main = async () => {
  const { slug, remove } = parseArgs();
  const organization = await prisma.organization.findUnique({ where: { slug }, select: { id: true, name: true } });

  if (!organization) {
    throw new Error(`Organization "${slug}" not found`);
  }

  console.log(`${remove ? 'Removing sample data from' : 'Adding sample data to'} ${organization.name} (${slug})`);

  if (remove) {
    await removeSampleData(organization.id);
  } else {
    await addSampleData(organization.id);
  }
};

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

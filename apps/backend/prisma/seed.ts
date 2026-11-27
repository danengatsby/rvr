import bcrypt from 'bcryptjs';
import {
  DiscountType,
  PrismaClient,
  DriverOnboardingStatus,
  DriverStatus,
  PlanType,
  PricingRuleType,
  RideStatus,
  UserRole,
  VehicleCategory,
  VehicleStatus,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { env } from '../src/config/env';
import { encryptSensitiveValue, hashSensitiveValue } from '../src/shared/security/sensitive-data';

export const seedIds = {
  defaultOrganization: '00000000-0000-0000-0000-000000000010',
  superAdminUser: '00000000-0000-0000-0000-000000000000',
  adminUser: '00000000-0000-0000-0000-000000000001',
  dispatcherUser: '00000000-0000-0000-0000-000000000002',
  driverUser1: '00000000-0000-0000-0000-000000000003',
  driverUser2: '00000000-0000-0000-0000-000000000004',
  driverUser3: '00000000-0000-0000-0000-000000000005',
  driverUser4: '00000000-0000-0000-0000-000000000006',
  driverUser5: '00000000-0000-0000-0000-000000000007',
  driverUser6: '00000000-0000-0000-0000-000000000008',
  driverUser7: '00000000-0000-0000-0000-000000000009',
  vehicle1: '10000000-0000-0000-0000-000000000001',
  vehicle2: '10000000-0000-0000-0000-000000000002',
  vehicle3: '10000000-0000-0000-0000-000000000003',
  vehicle4: '10000000-0000-0000-0000-000000000004',
  vehicle5: '10000000-0000-0000-0000-000000000005',
  vehicle6: '10000000-0000-0000-0000-000000000006',
  vehicle7: '10000000-0000-0000-0000-000000000007',
  driver1: '20000000-0000-0000-0000-000000000001',
  driver2: '20000000-0000-0000-0000-000000000002',
  driver3: '20000000-0000-0000-0000-000000000003',
  driver4: '20000000-0000-0000-0000-000000000004',
  driver5: '20000000-0000-0000-0000-000000000005',
  driver6: '20000000-0000-0000-0000-000000000006',
  driver7: '20000000-0000-0000-0000-000000000007',
  ride1: '30000000-0000-0000-0000-000000000001',
  ride2: '30000000-0000-0000-0000-000000000002',
  zoneCentru: '40000000-0000-0000-0000-000000000001',
  zoneNord: '40000000-0000-0000-0000-000000000002',
  pricingRuleRushHour: '50000000-0000-0000-0000-000000000001',
  pricingRuleNordPremium: '50000000-0000-0000-0000-000000000002',
  promoWelcome10: '60000000-0000-0000-0000-000000000001',
  shiftTemplateDay: '70000000-0000-0000-0000-000000000001',
  shiftTemplateNight: '70000000-0000-0000-0000-000000000002',
};

const withDefaultOrganization = <T extends Record<string, unknown>>(payload: T) => ({
  ...payload,
  organizationId: seedIds.defaultOrganization,
});

type SeedUserPasswordConfig = {
  email: string;
  envPassword?: string;
};

const createPrismaClient = () =>
  new PrismaClient({
    datasources: {
      db: {
        url: env.DATABASE_URL,
      },
    },
  });

const buildSeedPassword = ({ email, envPassword }: SeedUserPasswordConfig) => ({
  email,
  plainText: envPassword?.trim() || randomBytes(9).toString('base64url'),
});

const shouldLogSeedCredentials = env.NODE_ENV !== 'production' && process.env.SEED_LOG_CREDENTIALS === 'true';

const buildEncryptedCnpRecord = (cnp: string) => ({
  cnp: encryptSensitiveValue(cnp),
  cnpHash: hashSensitiveValue(cnp),
});

const approvedDriverOnboardingState = {
  onboardingStatus: DriverOnboardingStatus.APPROVED,
  onboardingStep: 4,
  rejectionReason: null,
  activatedAt: new Date('2026-03-01T08:00:00.000Z'),
  activatedBy: seedIds.adminUser,
};

const defaultAppConfigs = [
  {
    key: 'BRANDING',
    value: {
      displayName: 'Firma Taxi',
      primaryColor: '#1D9E75',
    },
  },
  {
    key: 'FEATURE_FLAGS',
    value: {
      multiTenant: false,
      clientApp: false,
      smartbill: false,
    },
  },
  {
    key: 'MAP_CENTER',
    value: {
      lat: 47.1585,
      lng: 27.6014,
    },
  },
  {
    key: 'MAP_DEFAULT_ZOOM',
    value: 13,
  },
  {
    key: 'MAP_BOUNDS',
    value: {
      latMin: 47.1085,
      latMax: 47.2085,
      lngMin: 27.5014,
      lngMax: 27.7014,
    },
  },
  {
    key: 'MAP_LABEL',
    value: 'Iași',
  },
  {
    key: 'DISPATCH_SETTINGS',
    value: {
      autoAssignEnabled: true,
      rideOfferTimeoutMs: 30000,
    },
  },
] as const;

type SeedVehicleDocumentType = 'CARTE' | 'TALON' | 'ITP' | 'RCA' | 'REVIZIE' | 'FOTOGRAFII' | 'ALTELE';

type BuildSeedVehicleDocumentsInput = {
  plateNumber: string;
  brand: string;
  model: string;
  issuedAt: string;
  itpExpiry: string;
  rcaExpiry: string;
  revizieExpiry: string;
};

const buildSeedVehicleDocument = (
  plateNumber: string,
  type: SeedVehicleDocumentType,
  suffix: string,
  overrides: Partial<{
    mimeType: string;
    sizeBytes: number;
    issuedAt: string;
    expiresAt: string;
    notes: string;
    uploadedAt: string;
  }> = {}
) => ({
  id: `${plateNumber.toLowerCase()}-${suffix}`,
  type,
  fileName:
    overrides.mimeType?.startsWith('image/') === true
      ? `${suffix}-${plateNumber.toLowerCase()}.jpg`
      : `${suffix}-${plateNumber.toLowerCase()}.pdf`,
  mimeType: overrides.mimeType ?? 'application/pdf',
  sizeBytes: overrides.sizeBytes ?? 245_000,
  issuedAt: overrides.issuedAt,
  expiresAt: overrides.expiresAt,
  notes: overrides.notes,
  uploadedAt: overrides.uploadedAt ?? '2026-03-05T08:30:00.000Z',
});

const buildSeedVehicleDocuments = ({
  plateNumber,
  brand,
  model,
  issuedAt,
  itpExpiry,
  rcaExpiry,
  revizieExpiry,
}: BuildSeedVehicleDocumentsInput) => [
  buildSeedVehicleDocument(plateNumber, 'CARTE', 'carte', {
    issuedAt,
    notes: `Carte de identitate arhivată pentru ${brand} ${model}.`,
    uploadedAt: '2026-03-01T08:30:00.000Z',
  }),
  buildSeedVehicleDocument(plateNumber, 'TALON', 'talon', {
    issuedAt,
    notes: `Talon operațional pentru ${plateNumber}.`,
    uploadedAt: '2026-03-01T09:00:00.000Z',
  }),
  buildSeedVehicleDocument(plateNumber, 'ITP', 'itp', {
    issuedAt: '2025-03-01',
    expiresAt: itpExpiry,
    notes: `Fișă ITP validă pentru ${plateNumber}.`,
    uploadedAt: '2026-03-02T10:00:00.000Z',
  }),
  buildSeedVehicleDocument(plateNumber, 'RCA', 'rca', {
    issuedAt: '2025-05-01',
    expiresAt: rcaExpiry,
    notes: `Poliță RCA încărcată în recordul vehiculului ${plateNumber}.`,
    uploadedAt: '2026-03-02T10:30:00.000Z',
  }),
  buildSeedVehicleDocument(plateNumber, 'REVIZIE', 'revizie', {
    issuedAt: '2025-11-01',
    expiresAt: revizieExpiry,
    notes: `Revizie tehnică programată pentru ${brand} ${model}.`,
    uploadedAt: '2026-03-03T09:15:00.000Z',
  }),
  buildSeedVehicleDocument(plateNumber, 'FOTOGRAFII', 'fotografii', {
    mimeType: 'image/jpeg',
    sizeBytes: 512_000,
    issuedAt: '2026-02-20',
    notes: `Set foto exterior și interior pentru ${plateNumber}.`,
    uploadedAt: '2026-03-04T15:45:00.000Z',
  }),
  buildSeedVehicleDocument(plateNumber, 'ALTELE', 'intern', {
    issuedAt: '2026-02-26',
    notes: `Document intern salvat pentru controlul flotei ${plateNumber}.`,
    uploadedAt: '2026-03-05T08:30:00.000Z',
  }),
];

const seedVehicleDocuments = {
  [seedIds.vehicle1]: buildSeedVehicleDocuments({
    plateNumber: 'IS-101-TAX',
    brand: 'Toyota',
    model: 'Corolla',
    issuedAt: '2024-01-15',
    itpExpiry: '2026-04-14',
    rcaExpiry: '2026-05-30',
    revizieExpiry: '2026-04-02',
  }),
  [seedIds.vehicle2]: buildSeedVehicleDocuments({
    plateNumber: 'IS-202-TAX',
    brand: 'Skoda',
    model: 'Octavia',
    issuedAt: '2023-07-10',
    itpExpiry: '2026-03-29',
    rcaExpiry: '2026-04-11',
    revizieExpiry: '2026-03-25',
  }),
  [seedIds.vehicle3]: buildSeedVehicleDocuments({
    plateNumber: 'IS-303-VIP',
    brand: 'Mercedes-Benz',
    model: 'E-Class',
    issuedAt: '2024-05-08',
    itpExpiry: '2026-08-19',
    rcaExpiry: '2026-09-01',
    revizieExpiry: '2026-05-21',
  }),
  [seedIds.vehicle4]: buildSeedVehicleDocuments({
    plateNumber: 'IS-404-ECO',
    brand: 'Renault',
    model: 'Zoe',
    issuedAt: '2024-02-11',
    itpExpiry: '2026-06-28',
    rcaExpiry: '2026-07-10',
    revizieExpiry: '2026-04-19',
  }),
  [seedIds.vehicle5]: buildSeedVehicleDocuments({
    plateNumber: 'IS-505-TAX',
    brand: 'Dacia',
    model: 'Logan',
    issuedAt: '2024-03-14',
    itpExpiry: '2026-05-12',
    rcaExpiry: '2026-06-22',
    revizieExpiry: '2026-04-09',
  }),
  [seedIds.vehicle6]: buildSeedVehicleDocuments({
    plateNumber: 'IS-606-VAN',
    brand: 'Volkswagen',
    model: 'Touran',
    issuedAt: '2023-11-18',
    itpExpiry: '2026-05-26',
    rcaExpiry: '2026-06-30',
    revizieExpiry: '2026-04-14',
  }),
  [seedIds.vehicle7]: buildSeedVehicleDocuments({
    plateNumber: 'IS-707-SUV',
    brand: 'Hyundai',
    model: 'Tucson',
    issuedAt: '2024-06-22',
    itpExpiry: '2026-09-14',
    rcaExpiry: '2026-10-03',
    revizieExpiry: '2026-05-11',
  }),
} as const;

export async function seedDatabase() {
  const prisma = createPrismaClient();
  const seedPasswords = {
    superAdmin: buildSeedPassword({
      email: 'superadmin@taxi.local',
      envPassword: env.SEED_SUPER_ADMIN_PASSWORD ?? env.SEED_ADMIN_PASSWORD,
    }),
    admin: buildSeedPassword({
      email: 'admin@taxi.local',
      envPassword: env.SEED_ADMIN_PASSWORD,
    }),
    dispatcher: buildSeedPassword({
      email: 'dispatch@taxi.local',
      envPassword: env.SEED_DISPATCHER_PASSWORD,
    }),
    drivers: {} as Record<string, { email: string; plainText: string }>,
  };

  for (const email of [
    'mihai@taxi.local',
    'alina@taxi.local',
    'victor@taxi.local',
    'ioana.munteanu@taxi.local',
    'radu.iftimie@taxi.local',
    'sorin.lupu@taxi.local',
    'elena.toma@taxi.local',
  ] as const) {
    seedPasswords.drivers[email] = buildSeedPassword({
      email,
      envPassword: env.SEED_DRIVER_PASSWORD,
    });
  }

  const passwordHashes = {
    superAdmin: await bcrypt.hash(seedPasswords.superAdmin.plainText, 12),
    admin: await bcrypt.hash(seedPasswords.admin.plainText, 12),
    dispatcher: await bcrypt.hash(seedPasswords.dispatcher.plainText, 12),
    drivers: {} as Record<string, string>,
  };

  for (const [email, password] of Object.entries(seedPasswords.drivers)) {
    passwordHashes.drivers[email] = await bcrypt.hash(password.plainText, 12);
  }

  await prisma.organization.upsert({
    where: { id: seedIds.defaultOrganization },
    update: {
      name: 'Firma Taxi',
      slug: 'default',
      plan: PlanType.PRO,
      isActive: true,
      settings: {
        branding: {
          displayName: 'Firma Taxi',
        },
        features: {
          multiTenant: false,
        },
      },
      billingEmail: 'billing@taxi.local',
    },
    create: {
      id: seedIds.defaultOrganization,
      name: 'Firma Taxi',
      slug: 'default',
      plan: PlanType.PRO,
      isActive: true,
      settings: {
        branding: {
          displayName: 'Firma Taxi',
        },
        features: {
          multiTenant: false,
        },
      },
      billingEmail: 'billing@taxi.local',
    },
  });

  for (const config of defaultAppConfigs) {
    await prisma.appConfig.upsert({
      where: {
        key_organizationId: {
          key: config.key,
          organizationId: seedIds.defaultOrganization,
        },
      },
      update: {
        value: config.value,
      },
      create: {
        key: config.key,
        value: config.value,
        organizationId: seedIds.defaultOrganization,
      },
    });
  }

  await prisma.user.upsert({
    where: { id: seedIds.superAdminUser },
    update: withDefaultOrganization({
      email: 'superadmin@taxi.local',
      passwordHash: passwordHashes.superAdmin,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.superAdminUser,
      email: 'superadmin@taxi.local',
      passwordHash: passwordHashes.superAdmin,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    }),
  });

  await prisma.user.upsert({
    where: { id: seedIds.adminUser },
    update: withDefaultOrganization({
      email: 'admin@taxi.local',
      passwordHash: passwordHashes.admin,
      role: UserRole.ADMIN,
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.adminUser,
      email: 'admin@taxi.local',
      passwordHash: passwordHashes.admin,
      role: UserRole.ADMIN,
      isActive: true,
    }),
  });

  await prisma.user.upsert({
    where: { id: seedIds.dispatcherUser },
    update: withDefaultOrganization({
      email: 'dispatch@taxi.local',
      passwordHash: passwordHashes.dispatcher,
      role: UserRole.DISPATCHER,
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.dispatcherUser,
      email: 'dispatch@taxi.local',
      passwordHash: passwordHashes.dispatcher,
      role: UserRole.DISPATCHER,
      isActive: true,
    }),
  });

  for (const [id, email] of [
    [seedIds.driverUser1, 'mihai@taxi.local'],
    [seedIds.driverUser2, 'alina@taxi.local'],
    [seedIds.driverUser3, 'victor@taxi.local'],
    [seedIds.driverUser4, 'ioana.munteanu@taxi.local'],
    [seedIds.driverUser5, 'radu.iftimie@taxi.local'],
    [seedIds.driverUser6, 'sorin.lupu@taxi.local'],
    [seedIds.driverUser7, 'elena.toma@taxi.local'],
  ] as const) {
    await prisma.user.upsert({
      where: { id },
      update: withDefaultOrganization({
        email,
        passwordHash: passwordHashes.drivers[email],
        role: UserRole.DRIVER,
        isActive: true,
      }),
      create: withDefaultOrganization({
        id,
        email,
        passwordHash: passwordHashes.drivers[email],
        role: UserRole.DRIVER,
        isActive: true,
      }),
    });
  }

  await prisma.tariffZone.upsert({
    where: { id: seedIds.zoneCentru },
    update: withDefaultOrganization({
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
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.zoneCentru,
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
      isActive: true,
    }),
  });

  await prisma.tariffZone.upsert({
    where: { id: seedIds.zoneNord },
    update: withDefaultOrganization({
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
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.zoneNord,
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
      isActive: true,
    }),
  });

  await prisma.pricingRule.upsert({
    where: { id: seedIds.pricingRuleRushHour },
    update: withDefaultOrganization({
      name: 'Ore de vârf',
      type: PricingRuleType.PEAK_HOURS,
      multiplier: 1.15,
      conditions: {
        daysOfWeek: [1, 2, 3, 4, 5],
        hours: [
          { start: 7, end: 10 },
          { start: 16, end: 19 },
        ],
      },
      priority: 30,
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.pricingRuleRushHour,
      name: 'Ore de vârf',
      type: PricingRuleType.PEAK_HOURS,
      multiplier: 1.15,
      conditions: {
        daysOfWeek: [1, 2, 3, 4, 5],
        hours: [
          { start: 7, end: 10 },
          { start: 16, end: 19 },
        ],
      },
      priority: 30,
      isActive: true,
    }),
  });

  await prisma.pricingRule.upsert({
    where: { id: seedIds.pricingRuleNordPremium },
    update: withDefaultOrganization({
      name: 'Supliment zonă premium nord',
      type: PricingRuleType.ZONE_PREMIUM,
      multiplier: 1.1,
      conditions: {
        zoneIds: [seedIds.zoneNord],
      },
      priority: 20,
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.pricingRuleNordPremium,
      name: 'Supliment zonă premium nord',
      type: PricingRuleType.ZONE_PREMIUM,
      multiplier: 1.1,
      conditions: {
        zoneIds: [seedIds.zoneNord],
      },
      priority: 20,
      isActive: true,
    }),
  });

  await prisma.promoCode.upsert({
    where: {
      code_organizationId: {
        code: 'WELCOME10',
        organizationId: seedIds.defaultOrganization,
      },
    },
    update: withDefaultOrganization({
      code: 'WELCOME10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      minRideValue: 20,
      maxUses: 200,
      validFrom: new Date('2026-01-01T00:00:00.000Z'),
      validUntil: new Date('2026-12-31T23:59:59.999Z'),
      isActive: true,
    }),
    create: withDefaultOrganization({
      id: seedIds.promoWelcome10,
      code: 'WELCOME10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      minRideValue: 20,
      maxUses: 200,
      validFrom: new Date('2026-01-01T00:00:00.000Z'),
      validUntil: new Date('2026-12-31T23:59:59.999Z'),
      isActive: true,
    }),
  });

  await prisma.shiftTemplate.upsert({
    where: { id: seedIds.shiftTemplateDay },
    update: withDefaultOrganization({
      name: 'Tura de zi',
      startHour: 8,
      endHour: 18,
      daysOfWeek: [1, 2, 3, 4, 5],
      minDrivers: 4,
    }),
    create: withDefaultOrganization({
      id: seedIds.shiftTemplateDay,
      name: 'Tura de zi',
      startHour: 8,
      endHour: 18,
      daysOfWeek: [1, 2, 3, 4, 5],
      minDrivers: 4,
    }),
  });

  await prisma.shiftTemplate.upsert({
    where: { id: seedIds.shiftTemplateNight },
    update: withDefaultOrganization({
      name: 'Tura de noapte',
      startHour: 18,
      endHour: 6,
      daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
      minDrivers: 2,
    }),
    create: withDefaultOrganization({
      id: seedIds.shiftTemplateNight,
      name: 'Tura de noapte',
      startHour: 18,
      endHour: 6,
      daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
      minDrivers: 2,
    }),
  });

  await prisma.vehicle.upsert({
    where: { id: seedIds.vehicle1 },
    update: withDefaultOrganization({
      plateNumber: 'IS-101-TAX',
      brand: 'Toyota',
      model: 'Corolla',
      year: 2021,
      vin: 'JTNBJ3HK0M3123456',
      color: 'Alb',
      category: VehicleCategory.SEDAN,
      seats: 4,
      kmTotal: 148220,
      itpExpiry: new Date('2026-04-14'),
      rcaExpiry: new Date('2026-05-30'),
      revizieExpiry: new Date('2026-04-02'),
      rovinietaExpiry: new Date('2026-07-18'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle1],
    }),
    create: withDefaultOrganization({
      id: seedIds.vehicle1,
      plateNumber: 'IS-101-TAX',
      brand: 'Toyota',
      model: 'Corolla',
      year: 2021,
      vin: 'JTNBJ3HK0M3123456',
      color: 'Alb',
      category: VehicleCategory.SEDAN,
      seats: 4,
      kmTotal: 148220,
      itpExpiry: new Date('2026-04-14'),
      rcaExpiry: new Date('2026-05-30'),
      revizieExpiry: new Date('2026-04-02'),
      rovinietaExpiry: new Date('2026-07-18'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle1],
    }),
  });

  await prisma.vehicle.upsert({
    where: { id: seedIds.vehicle2 },
    update: withDefaultOrganization({
      plateNumber: 'IS-202-TAX',
      brand: 'Skoda',
      model: 'Octavia',
      year: 2020,
      vin: 'TMBJR7NX0LY123456',
      color: 'Gri',
      category: VehicleCategory.SEDAN,
      seats: 4,
      kmTotal: 189400,
      itpExpiry: new Date('2026-03-29'),
      rcaExpiry: new Date('2026-04-11'),
      revizieExpiry: new Date('2026-03-25'),
      rovinietaExpiry: new Date('2026-05-01'),
      status: VehicleStatus.IN_REVIZIE,
      photos: seedVehicleDocuments[seedIds.vehicle2],
    }),
    create: withDefaultOrganization({
      id: seedIds.vehicle2,
      plateNumber: 'IS-202-TAX',
      brand: 'Skoda',
      model: 'Octavia',
      year: 2020,
      vin: 'TMBJR7NX0LY123456',
      color: 'Gri',
      category: VehicleCategory.SEDAN,
      seats: 4,
      kmTotal: 189400,
      itpExpiry: new Date('2026-03-29'),
      rcaExpiry: new Date('2026-04-11'),
      revizieExpiry: new Date('2026-03-25'),
      rovinietaExpiry: new Date('2026-05-01'),
      status: VehicleStatus.IN_REVIZIE,
      photos: seedVehicleDocuments[seedIds.vehicle2],
    }),
  });

  await prisma.vehicle.upsert({
    where: { id: seedIds.vehicle3 },
    update: withDefaultOrganization({
      plateNumber: 'IS-303-VIP',
      brand: 'Mercedes-Benz',
      model: 'E-Class',
      year: 2023,
      vin: 'W1KZF8DB6PA123456',
      color: 'Negru',
      category: VehicleCategory.PREMIUM,
      seats: 4,
      kmTotal: 62200,
      itpExpiry: new Date('2026-08-19'),
      rcaExpiry: new Date('2026-09-01'),
      revizieExpiry: new Date('2026-05-21'),
      rovinietaExpiry: new Date('2026-10-12'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle3],
    }),
    create: withDefaultOrganization({
      id: seedIds.vehicle3,
      plateNumber: 'IS-303-VIP',
      brand: 'Mercedes-Benz',
      model: 'E-Class',
      year: 2023,
      vin: 'W1KZF8DB6PA123456',
      color: 'Negru',
      category: VehicleCategory.PREMIUM,
      seats: 4,
      kmTotal: 62200,
      itpExpiry: new Date('2026-08-19'),
      rcaExpiry: new Date('2026-09-01'),
      revizieExpiry: new Date('2026-05-21'),
      rovinietaExpiry: new Date('2026-10-12'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle3],
    }),
  });

  for (const vehicle of [
    {
      id: seedIds.vehicle4,
      plateNumber: 'IS-404-ECO',
      brand: 'Renault',
      model: 'Zoe',
      year: 2022,
      vin: 'VF1AGVYB6NC123456',
      color: 'Verde',
      category: VehicleCategory.ELECTRIC,
      seats: 4,
      kmTotal: 91240,
      itpExpiry: new Date('2026-06-28'),
      rcaExpiry: new Date('2026-07-10'),
      revizieExpiry: new Date('2026-04-19'),
      rovinietaExpiry: new Date('2026-09-05'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle4],
    },
    {
      id: seedIds.vehicle5,
      plateNumber: 'IS-505-TAX',
      brand: 'Dacia',
      model: 'Logan',
      year: 2022,
      vin: 'UU1LSDAC565123456',
      color: 'Galben',
      category: VehicleCategory.SEDAN,
      seats: 4,
      kmTotal: 103580,
      itpExpiry: new Date('2026-05-12'),
      rcaExpiry: new Date('2026-06-22'),
      revizieExpiry: new Date('2026-04-09'),
      rovinietaExpiry: new Date('2026-08-30'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle5],
    },
    {
      id: seedIds.vehicle6,
      plateNumber: 'IS-606-VAN',
      brand: 'Volkswagen',
      model: 'Touran',
      year: 2021,
      vin: 'WVGZZZ1TZMW123456',
      color: 'Bleumarin',
      category: VehicleCategory.VAN,
      seats: 6,
      kmTotal: 164870,
      itpExpiry: new Date('2026-05-26'),
      rcaExpiry: new Date('2026-06-30'),
      revizieExpiry: new Date('2026-04-14'),
      rovinietaExpiry: new Date('2026-09-21'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle6],
    },
    {
      id: seedIds.vehicle7,
      plateNumber: 'IS-707-SUV',
      brand: 'Hyundai',
      model: 'Tucson',
      year: 2023,
      vin: 'TMAJ3815APJ123456',
      color: 'Albastru',
      category: VehicleCategory.SUV,
      seats: 5,
      kmTotal: 71890,
      itpExpiry: new Date('2026-09-14'),
      rcaExpiry: new Date('2026-10-03'),
      revizieExpiry: new Date('2026-05-11'),
      rovinietaExpiry: new Date('2026-11-02'),
      status: VehicleStatus.ACTIV,
      photos: seedVehicleDocuments[seedIds.vehicle7],
    },
  ]) {
    await prisma.vehicle.upsert({
      where: { id: vehicle.id },
      update: withDefaultOrganization(vehicle),
      create: withDefaultOrganization(vehicle),
    });
  }

  await prisma.driver.upsert({
    where: { id: seedIds.driver1 },
    update: withDefaultOrganization({
      userId: seedIds.driverUser1,
      fullName: 'Mihai Pavel',
      phone: '0722000101',
      ...buildEncryptedCnpRecord('1870101123456'),
      address: 'Șos. Păcurari 15, Iași',
      licenseNumber: 'B1234567',
      licenseCategory: 'B',
      licenseExpiry: new Date('2027-06-15'),
      ratingAvg: 4.91,
      totalRides: 2814,
      totalKm: 68410,
      status: DriverStatus.DISPONIBIL,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle1,
      hiredAt: new Date('2021-03-01'),
    }),
    create: withDefaultOrganization({
      id: seedIds.driver1,
      userId: seedIds.driverUser1,
      fullName: 'Mihai Pavel',
      phone: '0722000101',
      ...buildEncryptedCnpRecord('1870101123456'),
      address: 'Șos. Păcurari 15, Iași',
      licenseNumber: 'B1234567',
      licenseCategory: 'B',
      licenseExpiry: new Date('2027-06-15'),
      ratingAvg: 4.91,
      totalRides: 2814,
      totalKm: 68410,
      status: DriverStatus.DISPONIBIL,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle1,
      hiredAt: new Date('2021-03-01'),
    }),
  });

  await prisma.driver.upsert({
    where: { id: seedIds.driver2 },
    update: withDefaultOrganization({
      userId: seedIds.driverUser2,
      fullName: 'Alina Dobre',
      phone: '0722000102',
      ...buildEncryptedCnpRecord('2890112123456'),
      address: 'Bd. Tudor Vladimirescu 33, Iași',
      licenseNumber: 'B7654321',
      licenseCategory: 'B',
      licenseExpiry: new Date('2026-04-22'),
      ratingAvg: 4.77,
      totalRides: 2430,
      totalKm: 55700,
      status: DriverStatus.OFFLINE,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle2,
      hiredAt: new Date('2022-01-17'),
    }),
    create: withDefaultOrganization({
      id: seedIds.driver2,
      userId: seedIds.driverUser2,
      fullName: 'Alina Dobre',
      phone: '0722000102',
      ...buildEncryptedCnpRecord('2890112123456'),
      address: 'Bd. Tudor Vladimirescu 33, Iași',
      licenseNumber: 'B7654321',
      licenseCategory: 'B',
      licenseExpiry: new Date('2026-04-22'),
      ratingAvg: 4.77,
      totalRides: 2430,
      totalKm: 55700,
      status: DriverStatus.OFFLINE,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle2,
      hiredAt: new Date('2022-01-17'),
    }),
  });

  await prisma.driver.upsert({
    where: { id: seedIds.driver3 },
    update: withDefaultOrganization({
      userId: seedIds.driverUser3,
      fullName: 'Victor Stancu',
      phone: '0722000103',
      ...buildEncryptedCnpRecord('1830925123456'),
      address: 'Str. Palat 8, Iași',
      licenseNumber: 'B9012312',
      licenseCategory: 'B',
      licenseExpiry: new Date('2028-11-30'),
      ratingAvg: 4.96,
      totalRides: 1925,
      totalKm: 43990,
      status: DriverStatus.IN_CURSA,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle3,
      hiredAt: new Date('2023-02-10'),
    }),
    create: withDefaultOrganization({
      id: seedIds.driver3,
      userId: seedIds.driverUser3,
      fullName: 'Victor Stancu',
      phone: '0722000103',
      ...buildEncryptedCnpRecord('1830925123456'),
      address: 'Str. Palat 8, Iași',
      licenseNumber: 'B9012312',
      licenseCategory: 'B',
      licenseExpiry: new Date('2028-11-30'),
      ratingAvg: 4.96,
      totalRides: 1925,
      totalKm: 43990,
      status: DriverStatus.IN_CURSA,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle3,
      hiredAt: new Date('2023-02-10'),
    }),
  });

  for (const driver of [
    {
      id: seedIds.driver4,
      userId: seedIds.driverUser4,
      fullName: 'Ioana Munteanu',
      phone: '0722000104',
      ...buildEncryptedCnpRecord('2920218123456'),
      address: 'Bd. Carol I 21, Iași',
      licenseNumber: 'B4587213',
      licenseCategory: 'B',
      licenseExpiry: new Date('2029-02-14'),
      ratingAvg: 4.89,
      totalRides: 1678,
      totalKm: 38220,
      status: DriverStatus.DISPONIBIL,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle4,
      hiredAt: new Date('2023-06-12'),
    },
    {
      id: seedIds.driver5,
      userId: seedIds.driverUser5,
      fullName: 'Radu Iftimie',
      phone: '0722000105',
      ...buildEncryptedCnpRecord('1900719123456'),
      address: 'Str. Anastasie Panu 14, Iași',
      licenseNumber: 'B5124786',
      licenseCategory: 'B',
      licenseExpiry: new Date('2027-10-08'),
      ratingAvg: 4.83,
      totalRides: 2145,
      totalKm: 52160,
      status: DriverStatus.DISPONIBIL,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle5,
      hiredAt: new Date('2022-09-05'),
    },
    {
      id: seedIds.driver6,
      userId: seedIds.driverUser6,
      fullName: 'Sorin Lupu',
      phone: '0722000106',
      ...buildEncryptedCnpRecord('1861115123456'),
      address: 'Calea Chișinăului 29, Iași',
      licenseNumber: 'B6342719',
      licenseCategory: 'B',
      licenseExpiry: new Date('2028-07-19'),
      ratingAvg: 4.94,
      totalRides: 1986,
      totalKm: 47480,
      status: DriverStatus.IN_CURSA,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle6,
      hiredAt: new Date('2022-04-18'),
    },
    {
      id: seedIds.driver7,
      userId: seedIds.driverUser7,
      fullName: 'Elena Toma',
      phone: '0722000107',
      ...buildEncryptedCnpRecord('2910311123456'),
      address: 'Șos. Nicolina 44, Iași',
      licenseNumber: 'B7483125',
      licenseCategory: 'B',
      licenseExpiry: new Date('2027-12-01'),
      ratingAvg: 4.71,
      totalRides: 1354,
      totalKm: 30110,
      status: DriverStatus.OFFLINE,
      ...approvedDriverOnboardingState,
      currentVehicleId: seedIds.vehicle7,
      hiredAt: new Date('2024-01-22'),
    },
  ]) {
    await prisma.driver.upsert({
      where: { id: driver.id },
      update: withDefaultOrganization(driver),
      create: withDefaultOrganization(driver),
    });
  }

  for (const location of [
    {
      id: '50000000-0000-0000-0000-000000000001',
      driverId: seedIds.driver1,
      lat: 47.1742,
      lng: 27.5719,
      heading: 90,
      speedKmh: 0,
      accuracyM: 5,
      recordedAt: new Date(),
    },
    {
      id: '50000000-0000-0000-0000-000000000002',
      driverId: seedIds.driver2,
      lat: 47.1568,
      lng: 27.6157,
      heading: 45,
      speedKmh: 0,
      accuracyM: 6,
      recordedAt: new Date(),
    },
    {
      id: '50000000-0000-0000-0000-000000000003',
      driverId: seedIds.driver3,
      lat: 47.1453,
      lng: 27.5948,
      heading: 180,
      speedKmh: 32,
      accuracyM: 4,
      recordedAt: new Date(),
    },
    {
      id: '50000000-0000-0000-0000-000000000004',
      driverId: seedIds.driver4,
      lat: 47.1708,
      lng: 27.5846,
      heading: 120,
      speedKmh: 0,
      accuracyM: 5,
      recordedAt: new Date(),
    },
    {
      id: '50000000-0000-0000-0000-000000000005',
      driverId: seedIds.driver5,
      lat: 47.1621,
      lng: 27.6129,
      heading: 60,
      speedKmh: 0,
      accuracyM: 5,
      recordedAt: new Date(),
    },
    {
      id: '50000000-0000-0000-0000-000000000006',
      driverId: seedIds.driver6,
      lat: 47.1517,
      lng: 27.5586,
      heading: 210,
      speedKmh: 28,
      accuracyM: 4,
      recordedAt: new Date(),
    },
    {
      id: '50000000-0000-0000-0000-000000000007',
      driverId: seedIds.driver7,
      lat: 47.1819,
      lng: 27.6341,
      heading: 15,
      speedKmh: 0,
      accuracyM: 6,
      recordedAt: new Date(),
    },
  ] as const) {
    await prisma.driverLocation.upsert({
      where: { id: location.id },
      update: withDefaultOrganization(location),
      create: withDefaultOrganization(location),
    });
  }

  await prisma.ride.upsert({
    where: { id: seedIds.ride1 },
    update: withDefaultOrganization({
      driverId: seedIds.driver3,
      vehicleId: seedIds.vehicle3,
      dispatcherId: seedIds.dispatcherUser,
      pickupAddress: 'Piața Unirii, Iași',
      dropoffAddress: 'Aeroport Iași',
      pickupLat: 47.1662,
      pickupLng: 27.5798,
      dropoffLat: 47.1785,
      dropoffLng: 27.6206,
      distanceKm: 8.7,
      durationMin: 18,
      price: 54,
      tariffZoneId: seedIds.zoneNord,
      status: RideStatus.IN_PROGRESS,
      assignedAt: new Date(),
      startedAt: new Date(),
    }),
    create: withDefaultOrganization({
      id: seedIds.ride1,
      driverId: seedIds.driver3,
      vehicleId: seedIds.vehicle3,
      dispatcherId: seedIds.dispatcherUser,
      pickupAddress: 'Piața Unirii, Iași',
      dropoffAddress: 'Aeroport Iași',
      pickupLat: 47.1662,
      pickupLng: 27.5798,
      dropoffLat: 47.1785,
      dropoffLng: 27.6206,
      distanceKm: 8.7,
      durationMin: 18,
      price: 54,
      tariffZoneId: seedIds.zoneNord,
      status: RideStatus.IN_PROGRESS,
      assignedAt: new Date(),
      startedAt: new Date(),
    }),
  });

  await prisma.ride.upsert({
    where: { id: seedIds.ride2 },
    update: withDefaultOrganization({
      driverId: seedIds.driver1,
      vehicleId: seedIds.vehicle1,
      dispatcherId: seedIds.dispatcherUser,
      pickupAddress: 'Palas Mall, Iași',
      dropoffAddress: 'Universitatea Alexandru Ioan Cuza, Iași',
      pickupLat: 47.1588,
      pickupLng: 27.6014,
      dropoffLat: 47.1745,
      dropoffLng: 27.5716,
      distanceKm: 4.6,
      durationMin: 14,
      price: 31,
      tariffZoneId: seedIds.zoneCentru,
      status: RideStatus.ASSIGNED,
      assignedAt: new Date(),
    }),
    create: withDefaultOrganization({
      id: seedIds.ride2,
      driverId: seedIds.driver1,
      vehicleId: seedIds.vehicle1,
      dispatcherId: seedIds.dispatcherUser,
      pickupAddress: 'Palas Mall, Iași',
      dropoffAddress: 'Universitatea Alexandru Ioan Cuza, Iași',
      pickupLat: 47.1588,
      pickupLng: 27.6014,
      dropoffLat: 47.1745,
      dropoffLng: 27.5716,
      distanceKm: 4.6,
      durationMin: 14,
      price: 31,
      tariffZoneId: seedIds.zoneCentru,
      status: RideStatus.ASSIGNED,
      assignedAt: new Date(),
    }),
  });

  if (shouldLogSeedCredentials) {
    console.table([
      { email: seedPasswords.admin.email, password: seedPasswords.admin.plainText },
      { email: seedPasswords.dispatcher.email, password: seedPasswords.dispatcher.plainText },
      ...Object.values(seedPasswords.drivers).map(({ email, plainText }) => ({
        email,
        password: plainText,
      })),
    ]);
  } else if (env.NODE_ENV !== 'production') {
    console.info(
      'Database seeded without printing credentials. Set SEED_ADMIN_PASSWORD/SEED_DISPATCHER_PASSWORD/SEED_DRIVER_PASSWORD for deterministic logins or SEED_LOG_CREDENTIALS=true to print them explicitly.'
    );
  }

  await prisma.$disconnect();
}

const isDirectExecution = process.argv[1] ? fileURLToPath(import.meta.url) === process.argv[1] : false;

if (isDirectExecution) {
  seedDatabase().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

import { Prisma } from '@prisma/client';
import { decryptSensitiveValue, maskSensitiveValue } from '@/shared/security/sensitive-data';
import { geoConfigService } from '@/services/geo-config.service';
import type {
  DriverLocationRecord,
  DriverRecord,
  NotificationRecord,
  PaymentRecord,
  RideRecord,
  TariffZoneRecord,
  UserRecord,
  VehicleRecord,
} from '@/types/models.types';

const getDefaultMapCenter = () => geoConfigService.getCachedMapCenter();

const userSelect = Prisma.validator<Prisma.UserSelect>()({
  id: true,
  email: true,
  passwordHash: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      plan: true,
    },
  },
});

const vehicleInclude = Prisma.validator<Prisma.VehicleInclude>()({
  drivers: {
    select: {
      id: true,
      fullName: true,
    },
  },
});

const driverInclude = Prisma.validator<Prisma.DriverInclude>()({
  user: {
    select: {
      email: true,
      isActive: true,
    },
  },
  currentVehicle: {
    select: {
      plateNumber: true,
    },
  },
  documentFiles: {
    orderBy: {
      uploadedAt: 'desc',
    },
    select: {
      id: true,
      type: true,
      fileKey: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      status: true,
      reviewedBy: true,
      reviewedAt: true,
      rejectionNote: true,
      issuedAt: true,
      expiresAt: true,
      notes: true,
      uploadedAt: true,
    },
  },
  locations: {
    orderBy: {
      recordedAt: 'desc',
    },
    take: 1,
  },
});

const rideInclude = Prisma.validator<Prisma.RideInclude>()({
  client: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  driver: {
    select: {
      id: true,
      fullName: true,
      phone: true,
    },
  },
  vehicle: {
    select: {
      id: true,
      plateNumber: true,
    },
  },
  tariffZone: {
    select: {
      id: true,
      name: true,
    },
  },
  corporateAccount: {
    select: {
      id: true,
      name: true,
    },
  },
  promoCode: {
    select: {
      code: true,
    },
  },
  rating: {
    select: {
      score: true,
      comment: true,
      createdAt: true,
    },
  },
});

const paymentSelect = Prisma.validator<Prisma.PaymentSelect>()({
  id: true,
  rideId: true,
  amount: true,
  method: true,
  status: true,
  stripePaymentId: true,
  stripePaymentIntentId: true,
  stripeClientSecret: true,
  stripePaymentMethodId: true,
  stripeStatus: true,
  invoiceNumber: true,
  receiptUrl: true,
  receiptSentAt: true,
  failureReason: true,
  paidAt: true,
  refundedAt: true,
  refundReason: true,
  stripeRefundId: true,
  createdAt: true,
});

const notificationSelect = Prisma.validator<Prisma.NotificationSelect>()({
  id: true,
  userId: true,
  type: true,
  title: true,
  body: true,
  data: true,
  isRead: true,
  createdAt: true,
});

const tariffZoneSelect = Prisma.validator<Prisma.TariffZoneSelect>()({
  id: true,
  name: true,
  description: true,
  polygon: true,
  baseFare: true,
  pricePerKm: true,
  pricePerMin: true,
  nightMultiplier: true,
  weekendMultiplier: true,
  priority: true,
  isDefault: true,
  isActive: true,
});

type UserEntity = Prisma.UserGetPayload<{ select: typeof userSelect }>;
type VehicleEntity = Prisma.VehicleGetPayload<{ include: typeof vehicleInclude }>;
type DriverEntity = Prisma.DriverGetPayload<{ include: typeof driverInclude }>;
type DriverDocumentEntity = NonNullable<DriverEntity['documentFiles']>[number];
type RideEntity = Prisma.RideGetPayload<{ include: typeof rideInclude }>;
type PaymentEntity = Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>;
type NotificationEntity = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>;
type TariffZoneEntity = Prisma.TariffZoneGetPayload<{ select: typeof tariffZoneSelect }>;
type DriverAvatarRecord = NonNullable<DriverRecord['avatar']>;
type DriverDocumentRecord = NonNullable<DriverRecord['documents']>[number];
type VehicleDocumentRecord = NonNullable<VehicleRecord['documents']>[number];

const toNumber = (value: Prisma.Decimal | number | null | undefined) => {
  if (value === null || value === undefined) {
    return 0;
  }

  return Number(value);
};

const toTimestamp = (value?: Date | null) => value?.toISOString();

const toDateString = (value?: Date | null) => {
  if (!value) {
    return undefined;
  }

  return value.toISOString().slice(0, 10);
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const toOptionalString = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : undefined);

const toOptionalNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

const isVehicleDocumentRecord = (value: unknown): value is VehicleDocumentRecord =>
  isRecord(value) && typeof value.id === 'string' && typeof value.type === 'string' && typeof value.fileName === 'string';

const isDriverAvatarRecord = (value: unknown): value is DriverAvatarRecord =>
  isRecord(value) && typeof value.fileName === 'string';

const isDriverDocumentRecord = (value: unknown): value is DriverDocumentRecord =>
  isRecord(value) && typeof value.id === 'string' && typeof value.type === 'string' && typeof value.fileName === 'string';

const splitFullName = (fullName: string) => {
  const [firstName = fullName, ...rest] = fullName.trim().split(/\s+/);

  return {
    firstName,
    lastName: rest.join(' ') || undefined,
  };
};

export const mapVehicleDocumentsValue = (value: Prisma.JsonValue | null | undefined): VehicleDocumentRecord[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(isVehicleDocumentRecord)
    .map((document) => ({
      id: document.id,
      type: document.type as VehicleDocumentRecord['type'],
      fileName: document.fileName,
      mimeType: toOptionalString(document.mimeType),
      sizeBytes: toOptionalNumber(document.sizeBytes),
      issuedAt: toOptionalString(document.issuedAt),
      expiresAt: toOptionalString(document.expiresAt),
      notes: toOptionalString(document.notes),
      storageKey: toOptionalString(document.storageKey),
      downloadUrl: toOptionalString(document.downloadUrl),
      uploadedAt: toOptionalString(document.uploadedAt) ?? new Date().toISOString(),
    }));
};

export const mapDriverAvatarValue = (value: Prisma.JsonValue | null | undefined): DriverAvatarRecord | undefined => {
  if (!isDriverAvatarRecord(value)) {
    return undefined;
  }

  return {
    fileName: value.fileName,
    mimeType: toOptionalString(value.mimeType),
    sizeBytes: toOptionalNumber(value.sizeBytes),
    storageKey: toOptionalString(value.storageKey),
    downloadUrl: toOptionalString(value.downloadUrl),
    uploadedAt: toOptionalString(value.uploadedAt) ?? new Date().toISOString(),
  };
};

export const mapDriverDocumentsValue = (value: Prisma.JsonValue | null | undefined): DriverDocumentRecord[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(isDriverDocumentRecord)
    .map((document) => ({
      id: document.id,
      type: document.type as DriverDocumentRecord['type'],
      fileName: document.fileName,
      mimeType: toOptionalString(document.mimeType),
      sizeBytes: toOptionalNumber(document.sizeBytes),
      issuedAt: toOptionalString(document.issuedAt),
      expiresAt: toOptionalString(document.expiresAt),
      notes: toOptionalString(document.notes),
      storageKey: toOptionalString(document.storageKey),
      downloadUrl: toOptionalString(document.downloadUrl),
      uploadedAt: toOptionalString(document.uploadedAt) ?? new Date().toISOString(),
    }));
};

const mapDriverDocumentEntity = (driverId: string, document: DriverDocumentEntity): DriverDocumentRecord => ({
  id: document.id,
  type: document.type as DriverDocumentRecord['type'],
  fileName: document.fileName,
  mimeType: document.mimeType,
  sizeBytes: document.sizeBytes ?? undefined,
  status: document.status,
  reviewedBy: document.reviewedBy ?? undefined,
  reviewedAt: toTimestamp(document.reviewedAt),
  rejectionNote: document.rejectionNote ?? undefined,
  issuedAt: toDateString(document.issuedAt),
  expiresAt: toDateString(document.expiresAt),
  notes: document.notes ?? undefined,
  storageKey: document.fileKey,
  downloadUrl: `/api/drivers/${driverId}/documents/${document.id}/file`,
  previewUrl: `/api/drivers/${driverId}/documents/${document.id}/preview`,
  uploadedAt: toTimestamp(document.uploadedAt) ?? new Date().toISOString(),
});

export const mapVehiclePhotosValue = (value: Prisma.JsonValue | null | undefined) =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

export const userSelectFields = userSelect;
export const vehicleIncludeRelations = vehicleInclude;
export const driverIncludeRelations = driverInclude;
export const rideIncludeRelations = rideInclude;
export const paymentSelectFields = paymentSelect;
export const notificationSelectFields = notificationSelect;
export const tariffZoneSelectFields = tariffZoneSelect;

export const mapUserRecord = (user: UserEntity): UserRecord => ({
  id: user.id,
  email: user.email,
  passwordHash: user.passwordHash,
  role: user.role,
  organizationId: user.organization?.id ?? undefined,
  organizationName: user.organization?.name ?? undefined,
  organizationSlug: user.organization?.slug ?? undefined,
  organizationPlan: user.organization?.plan ?? undefined,
  isActive: user.isActive,
  lastLoginAt: toTimestamp(user.lastLoginAt),
});

export const mapVehicleRecord = (vehicle: VehicleEntity): VehicleRecord => ({
  id: vehicle.id,
  plateNumber: vehicle.plateNumber,
  brand: vehicle.brand,
  model: vehicle.model,
  year: vehicle.year,
  vin: vehicle.vin,
  color: vehicle.color ?? undefined,
  category: vehicle.category ?? 'SEDAN',
  seats: vehicle.seats,
  kmTotal: vehicle.kmTotal,
  itpExpiry: toDateString(vehicle.itpExpiry) ?? '',
  rcaExpiry: toDateString(vehicle.rcaExpiry) ?? '',
  revizieExpiry: toDateString(vehicle.revizieExpiry),
  rovinietaExpiry: toDateString(vehicle.rovinietaExpiry),
  status: vehicle.status,
  photos: mapVehiclePhotosValue(vehicle.photos),
  documents: mapVehicleDocumentsValue(vehicle.photos),
  assignedDriverId: vehicle.drivers[0]?.id,
  assignedDriverName: vehicle.drivers[0]?.fullName,
  createdAt: toTimestamp(vehicle.createdAt) ?? '',
  updatedAt: toTimestamp(vehicle.updatedAt) ?? '',
});

export const mapDriverRecord = (driver: DriverEntity): DriverRecord => ({
  ...splitFullName(driver.fullName),
  id: driver.id,
  userId: driver.userId,
  email: driver.user.email,
  isActive: driver.user.isActive,
  fullName: driver.fullName,
  phone: driver.phone,
  cnp: maskSensitiveValue(decryptSensitiveValue(driver.cnp)),
  address: driver.address ?? '',
  licenseNumber: driver.licenseNumber,
  licenseCategory: driver.licenseCategory ?? '',
  licenseExpiry: toDateString(driver.licenseExpiry) ?? '',
  ratingAvg: toNumber(driver.ratingAvg),
  totalRides: driver.totalRides,
  totalKm: toNumber(driver.totalKm),
  status: driver.status,
  currentVehicleId: driver.currentVehicleId ?? undefined,
  currentVehiclePlate: driver.currentVehicle?.plateNumber,
  hiredAt: toDateString(driver.hiredAt) ?? '',
  currentLat: toNumber(driver.lastLat) || toNumber(driver.locations[0]?.lat) || getDefaultMapCenter().lat,
  currentLng: toNumber(driver.lastLng) || toNumber(driver.locations[0]?.lng) || getDefaultMapCenter().lng,
  lastSeenAt: toTimestamp(driver.lastSeenAt ?? driver.locations[0]?.recordedAt),
  avatar: mapDriverAvatarValue(driver.avatar),
  documents: [
    ...driver.documentFiles.map((document) => mapDriverDocumentEntity(driver.id, document)),
    ...mapDriverDocumentsValue(driver.documents).filter(
      (legacyDocument) => !driver.documentFiles.some((document) => document.id === legacyDocument.id)
    ),
  ],
  onboardingStatus: driver.onboardingStatus,
  onboardingStep: driver.onboardingStep,
  rejectionReason: driver.rejectionReason ?? undefined,
  activatedAt: toTimestamp(driver.activatedAt),
  activatedBy: driver.activatedBy ?? undefined,
  createdAt: toTimestamp(driver.createdAt) ?? '',
  updatedAt: toTimestamp(driver.updatedAt) ?? '',
});

export const mapRideRecord = (ride: RideEntity): RideRecord => ({
  id: ride.id,
  clientId: ride.clientId ?? undefined,
  clientName: ride.client?.name ?? ride.corporateAccount?.name ?? undefined,
  clientPhone: ride.client?.phone ?? undefined,
  driverId: ride.driverId ?? undefined,
  driverName: ride.driver?.fullName,
  vehicleId: ride.vehicleId ?? undefined,
  vehiclePlate: ride.vehicle?.plateNumber,
  dispatcherId: ride.dispatcherId ?? undefined,
  corporateAccountId: ride.corporateAccountId ?? undefined,
  invoiceId: ride.invoiceId ?? undefined,
  pickupAddress: ride.pickupAddress,
  dropoffAddress: ride.dropoffAddress,
  pickupLat: toNumber(ride.pickupLat),
  pickupLng: toNumber(ride.pickupLng),
  dropoffLat: toNumber(ride.dropoffLat),
  dropoffLng: toNumber(ride.dropoffLng),
  distanceKm: toNumber(ride.distanceKm),
  durationMin: ride.durationMin ?? 0,
  price: toNumber(ride.price),
  priceBeforeDiscount: ride.priceBeforeDiscount === null ? undefined : toNumber(ride.priceBeforeDiscount),
  promoDiscount: toNumber(ride.promoDiscount),
  tariffZoneId: ride.tariffZoneId ?? undefined,
  zoneName: ride.tariffZone?.name,
  promoCode: ride.promoCode?.code ?? undefined,
  appliedPricingRules: Array.isArray(ride.pricingRuleSnapshot)
    ? ride.pricingRuleSnapshot
        .map((entry) =>
          entry && typeof entry === 'object' && 'name' in entry && typeof entry.name === 'string' ? entry.name : undefined
        )
        .filter((entry): entry is string => Boolean(entry))
    : undefined,
  paymentMethod: ride.paymentMethod,
  status: ride.status,
  cancelReason: ride.cancelReason ?? undefined,
  notes: ride.notes ?? undefined,
  assignedAt: toTimestamp(ride.assignedAt),
  arrivedAt: toTimestamp(ride.arrivedAt),
  startedAt: toTimestamp(ride.startedAt),
  completedAt: toTimestamp(ride.completedAt),
  cancelledAt: toTimestamp(ride.cancelledAt),
  cancelledBy: ride.cancelledBy ?? undefined,
  createdAt: toTimestamp(ride.createdAt) ?? '',
  ratingScore: ride.rating?.score as RideRecord['ratingScore'],
  ratingComment: ride.rating?.comment ?? undefined,
  ratedAt: toTimestamp(ride.rating?.createdAt),
});

export const mapPaymentRecord = (payment: PaymentEntity): PaymentRecord => ({
  id: payment.id,
  rideId: payment.rideId,
  amount: toNumber(payment.amount),
  method: payment.method,
  status: payment.status,
  stripePaymentId: payment.stripePaymentId ?? undefined,
  stripePaymentIntentId: payment.stripePaymentIntentId ?? undefined,
  stripeClientSecret: payment.stripeClientSecret ?? undefined,
  stripePaymentMethodId: payment.stripePaymentMethodId ?? undefined,
  stripeStatus: payment.stripeStatus ?? undefined,
  invoiceNumber: payment.invoiceNumber ?? undefined,
  receiptUrl: payment.receiptUrl ?? undefined,
  receiptSentAt: toTimestamp(payment.receiptSentAt),
  failureReason: payment.failureReason ?? undefined,
  paidAt: toTimestamp(payment.paidAt),
  refundedAt: toTimestamp(payment.refundedAt),
  refundReason: payment.refundReason ?? undefined,
  stripeRefundId: payment.stripeRefundId ?? undefined,
  createdAt: toTimestamp(payment.createdAt) ?? '',
});

export const mapNotificationRecord = (notification: NotificationEntity): NotificationRecord => ({
  id: notification.id,
  userId: notification.userId ?? '',
  type: notification.type ?? '',
  title: notification.title ?? '',
  body: notification.body ?? '',
  data: isRecord(notification.data) ? notification.data : undefined,
  isRead: notification.isRead,
  createdAt: toTimestamp(notification.createdAt) ?? '',
});

export const mapTariffZoneRecord = (zone: TariffZoneEntity): TariffZoneRecord => ({
  id: zone.id,
  name: zone.name,
  description: zone.description ?? '',
  polygon: Array.isArray(zone.polygon) ? (zone.polygon as Array<{ lat: number; lng: number }>) : [],
  baseFare: toNumber(zone.baseFare),
  pricePerKm: toNumber(zone.pricePerKm),
  pricePerMin: toNumber(zone.pricePerMin),
  nightMultiplier: toNumber(zone.nightMultiplier),
  weekendMultiplier: toNumber(zone.weekendMultiplier),
  priority: zone.priority,
  isDefault: zone.isDefault,
  isActive: zone.isActive,
});

export const mapDriverLocationRecord = (
  location: Prisma.DriverLocationGetPayload<{}>
): DriverLocationRecord => ({
  id: location.id,
  driverId: location.driverId,
  lat: toNumber(location.lat),
  lng: toNumber(location.lng),
  heading: location.heading ?? 0,
  speedKmh: location.speedKmh ?? 0,
  accuracyM: location.accuracyM ?? 0,
  recordedAt: toTimestamp(location.recordedAt) ?? '',
});

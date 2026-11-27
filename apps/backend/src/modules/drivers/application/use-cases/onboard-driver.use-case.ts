import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { DocumentStatus, DriverOnboardingStatus, Prisma, type DriverDocumentType } from '@prisma/client';
import {
  ADMIN_REVIEW_ROLES,
  DRIVER_ONBOARDING_DOCUMENT_TYPES,
  DRIVER_REQUIRED_ONBOARDING_DOCUMENT_TYPES,
  driverAssignVehicleSchema,
  driverDocumentCreateSchema,
  driverOnboardingCreateSchema,
  driverOnboardingReviewSchema,
  type DriverDocumentCreateInput,
  type DriverOnboardingCreateInput,
  type DriverOnboardingReviewInput,
  type DriverRecord,
} from '@taxi/shared';
import { env } from '@/config/env';
import { prisma, runInTransaction, type DatabaseClient } from '@/config/database';
import { bcryptPasswordHasherAdapter } from '@/modules/auth/infrastructure/security/bcrypt-password-hasher.adapter';
import { driversRepository } from '@/repositories/drivers.repository';
import { driverIncludeRelations, mapDriverRecord } from '@/repositories/mappers';
import { emailService } from '@/services/email.service';
import { storageService } from '@/services/storage.service';
import { ConflictError, ForbiddenError, NotFoundError } from '@/shared/domain/domain.error';
import { fileUploadPolicies, validateUploadedFile } from '@/shared/files/uploaded-file';
import { encryptSensitiveValue, hashSensitiveValue } from '@/shared/security/sensitive-data';

const onboardingDocumentTypes = new Set<string>(DRIVER_ONBOARDING_DOCUMENT_TYPES);
const requiredOnboardingDocumentTypes = [...DRIVER_REQUIRED_ONBOARDING_DOCUMENT_TYPES] as DriverDocumentType[];
const activeRideStatuses = ['ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS'] as const;
const driverOnboardingUpdateSchema = driverOnboardingCreateSchema
  .partial()
  .extend({
    onboardingStep: z.coerce.number().int().min(1).max(4).optional(),
  })
  .superRefine((payload, context) => {
    const hasProvidedStep = payload.onboardingStep !== undefined;

    if (!hasProvidedStep) {
      return;
    }

    if (payload.onboardingStep === 3 && payload.firstName && payload.firstName.trim().length < 2) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['firstName'],
        message: 'Prenumele nu este valid pentru dosarul de onboarding.',
      });
    }
  });

type DriverOnboardingUpdateInput = z.infer<typeof driverOnboardingUpdateSchema>;
type OnboardingDriverEntity = Prisma.DriverGetPayload<{ include: typeof driverIncludeRelations }>;
type DriverOnboardingStatusPayload = {
  driver: DriverRecord;
  currentStep: number;
  resumeStep: number;
  documentsComplete: boolean;
  vehicleAssigned: boolean;
  canActivate: boolean;
  canDeactivate: boolean;
  canDelete: boolean;
  hasActiveRide: boolean;
};

const normalizeFullName = (payload: Pick<DriverOnboardingCreateInput, 'firstName' | 'lastName'>) =>
  `${payload.firstName.trim()} ${payload.lastName.trim()}`.replace(/\s+/g, ' ').trim();

const buildTempPassword = () => randomBytes(12).toString('base64url');

const resolveDriverLoginUrl = () => env.WEB_APP_URL;

const splitFullName = (fullName: string) => {
  const [firstName = fullName, ...rest] = fullName.trim().split(/\s+/);

  return {
    firstName,
    lastName: rest.join(' ') || '',
  };
};

const normalizeOptionalText = (value?: string) => {
  const trimmedValue = value?.trim();
  return trimmedValue ? trimmedValue : undefined;
};

const normalizeRequestedOnboardingStep = (step?: number) => {
  if (!step) {
    return undefined;
  }

  return Math.min(Math.max(step, 2), 4);
};

const findDriverEntityById = async (driverId: string, db: DatabaseClient = prisma) =>
  db.driver.findUnique({
    where: {
      id: driverId,
    },
    include: driverIncludeRelations,
  });

const ensureDriverEntityExists = async (driverId: string, db: DatabaseClient = prisma) => {
  const driver = await findDriverEntityById(driverId, db);

  if (!driver) {
    throw new NotFoundError(`Driver ${driverId} was not found`, 'DRIVER_NOT_FOUND');
  }

  return driver;
};

const ensureDriverExists = async (driverId: string) => {
  const driver = await driversRepository.findById(driverId);

  if (!driver) {
    throw new NotFoundError(`Driver ${driverId} was not found`, 'DRIVER_NOT_FOUND');
  }

  return driver;
};

const hasAllRequiredDocuments = (driver: Pick<OnboardingDriverEntity, 'documentFiles'>) => {
  const uploadedDocumentTypes = new Set(
    driver.documentFiles
      .filter((document) => requiredOnboardingDocumentTypes.includes(document.type) && document.status !== DocumentStatus.REJECTED)
      .map((document) => document.type)
  );

  return requiredOnboardingDocumentTypes.every((documentType) => uploadedDocumentTypes.has(documentType));
};

const hasDriverActiveRide = async (driverId: string, db: DatabaseClient = prisma) => {
  const activeRide = await db.ride.findFirst({
    where: {
      driverId,
      status: {
        in: [...activeRideStatuses],
      },
    },
    select: {
      id: true,
    },
  });

  return Boolean(activeRide);
};

const assertDriverHasNoActiveRides = async (driverId: string, db: DatabaseClient = prisma) => {
  if (await hasDriverActiveRide(driverId, db)) {
    throw new ConflictError(
      'Șoferul are curse active și nu poate fi dezactivat sau arhivat în acest moment.',
      'DRIVER_HAS_ACTIVE_RIDES'
    );
  }
};

const resolveResumeStep = (
  onboardingStatus: DriverOnboardingStatus,
  documentsComplete: boolean,
  vehicleAssigned: boolean
) => {
  switch (onboardingStatus) {
    case DriverOnboardingStatus.PENDING_VEHICLE:
      return 3;
    case DriverOnboardingStatus.PENDING_REVIEW:
    case DriverOnboardingStatus.APPROVED:
      return 4;
    case DriverOnboardingStatus.REJECTED:
      return documentsComplete ? (vehicleAssigned ? 2 : 3) : 2;
    case DriverOnboardingStatus.PENDING_PERSONAL_DATA:
    case DriverOnboardingStatus.PENDING_DOCUMENTS:
    default:
      return 2;
  }
};

const buildOnboardingStatusPayload = async (
  driver: OnboardingDriverEntity,
  db: DatabaseClient = prisma
): Promise<DriverOnboardingStatusPayload> => {
  const documentsComplete = hasAllRequiredDocuments(driver);
  const vehicleAssigned = Boolean(driver.currentVehicleId);
  const hasActiveRide = await hasDriverActiveRide(driver.id, db);
  const currentStep = Math.min(Math.max(driver.onboardingStep || 2, 2), 4);

  return {
    driver: mapDriverRecord(driver),
    currentStep,
    resumeStep: resolveResumeStep(driver.onboardingStatus, documentsComplete, vehicleAssigned),
    documentsComplete,
    vehicleAssigned,
    canActivate:
      !driver.user.isActive && (driver.onboardingStatus === DriverOnboardingStatus.APPROVED || (documentsComplete && vehicleAssigned)),
    canDeactivate: driver.user.isActive && !hasActiveRide,
    canDelete: !hasActiveRide,
    hasActiveRide,
  };
};

const resolveOnboardingDraftTransition = ({
  currentStatus,
  requestedStep,
  documentsComplete,
  vehicleAssigned,
}: {
  currentStatus: DriverOnboardingStatus;
  requestedStep?: number;
  documentsComplete: boolean;
  vehicleAssigned: boolean;
}) => {
  if (!requestedStep) {
    return null;
  }

  if (currentStatus === DriverOnboardingStatus.APPROVED && requestedStep < 4) {
    throw new ConflictError(
      'Un dosar aprobat nu poate fi mutat înapoi prin fluxul de onboarding.',
      'DRIVER_ONBOARDING_ALREADY_APPROVED'
    );
  }

  switch (requestedStep) {
    case 2:
      return {
        onboardingStatus: DriverOnboardingStatus.PENDING_DOCUMENTS,
        onboardingStep: 2,
        rejectionReason: null,
      };
    case 3:
      if (!documentsComplete) {
        throw new ConflictError(
          'Nu poți avansa la vehicul fără toate documentele obligatorii.',
          'DRIVER_ONBOARDING_DOCUMENTS_INCOMPLETE'
        );
      }

      return {
        onboardingStatus: DriverOnboardingStatus.PENDING_VEHICLE,
        onboardingStep: 3,
        rejectionReason: null,
      };
    case 4:
      if (!documentsComplete) {
        throw new ConflictError(
          'Nu poți trimite dosarul la review fără toate documentele obligatorii.',
          'DRIVER_ONBOARDING_DOCUMENTS_INCOMPLETE'
        );
      }

      if (!vehicleAssigned) {
        throw new ConflictError(
          'Nu poți trimite dosarul la review fără vehicul alocat.',
          'DRIVER_ONBOARDING_VEHICLE_MISSING'
        );
      }

      return {
        onboardingStatus: DriverOnboardingStatus.PENDING_REVIEW,
        onboardingStep: 4,
        rejectionReason: null,
      };
    default:
      return null;
  }
};

const buildArchivedEmail = (driverId: string, currentEmail: string) => {
  const suffix = driverId.replace(/-/g, '').slice(-12);
  const [localPart = 'driver', domain = 'taxi.local'] = currentEmail.split('@');

  return `archived+${suffix}-${localPart}@${domain}`;
};

const buildArchivedPhone = (driverId: string) => `999${driverId.replace(/-/g, '').slice(-12)}`;

const buildArchivedLicenseNumber = (driverId: string) => `DEL-${driverId.replace(/-/g, '').slice(-12)}`;

const getPendingReviewDrivers = async () => {
  const drivers = await prisma.driver.findMany({
    where: {
      onboardingStatus: 'PENDING_REVIEW',
    },
    orderBy: {
      createdAt: 'desc',
    },
    include: driverIncludeRelations,
  });

  return drivers.map(mapDriverRecord);
};

const notifyAdminsForReview = async (driver: DriverRecord) => {
  const admins = await prisma.user.findMany({
    where: {
      role: {
        in: [...ADMIN_REVIEW_ROLES],
      },
      isActive: true,
    },
    select: {
      email: true,
    },
  });

  await Promise.all(
    admins.map((admin) =>
      emailService.send({
        to: admin.email,
        template: 'driver-pending-review',
        vars: {
          driverId: driver.id,
          driverName: driver.fullName,
          reviewUrl: `${resolveDriverLoginUrl()}/drivers`,
        },
      })
    )
  );
};

const updateOnboardingStatusFromDocuments = async (driverId: string) => {
  const uploadedDocuments = await prisma.driverDocument.findMany({
    where: {
      driverId,
      type: {
        in: requiredOnboardingDocumentTypes,
      },
      status: {
        not: 'REJECTED',
      },
    },
    select: {
      type: true,
    },
  });
  const uploadedDocumentTypes = new Set(uploadedDocuments.map((document) => document.type));
  const allRequiredDocumentsPresent = requiredOnboardingDocumentTypes.every((type) => uploadedDocumentTypes.has(type));

  if (!allRequiredDocumentsPresent) {
    return;
  }

  await prisma.driver.update({
    where: {
      id: driverId,
    },
    data: {
      onboardingStatus: DriverOnboardingStatus.PENDING_VEHICLE,
      onboardingStep: 3,
      rejectionReason: null,
    },
  });
};

const approveDocumentsForDriver = (driverId: string, adminId: string, now: Date, db: DatabaseClient = prisma) =>
  db.driverDocument.updateMany({
    where: {
      driverId,
      status: {
        in: [DocumentStatus.PENDING, DocumentStatus.REJECTED, DocumentStatus.EXPIRED],
      },
    },
    data: {
      status: DocumentStatus.APPROVED,
      reviewedBy: adminId,
      reviewedAt: now,
      rejectionNote: null,
    },
  });

const rejectPendingDocumentsForDriver = (
  driverId: string,
  adminId: string,
  rejectionReason: string,
  now: Date,
  db: DatabaseClient = prisma
) =>
  db.driverDocument.updateMany({
    where: {
      driverId,
      status: {
        in: [DocumentStatus.PENDING, DocumentStatus.APPROVED],
      },
    },
    data: {
      status: DocumentStatus.REJECTED,
      reviewedBy: adminId,
      reviewedAt: now,
      rejectionNote: rejectionReason,
    },
  });

const assertDriverReadyForApproval = async (driverId: string) => {
  const [driver, requiredDocuments] = await Promise.all([
    prisma.driver.findUnique({
      where: {
        id: driverId,
      },
      select: {
        currentVehicleId: true,
        onboardingStatus: true,
      },
    }),
    prisma.driverDocument.findMany({
      where: {
        driverId,
        type: {
          in: requiredOnboardingDocumentTypes,
        },
        status: {
          not: 'REJECTED',
        },
      },
      select: {
        type: true,
      },
    }),
  ]);

  if (!driver) {
    throw new NotFoundError(`Driver ${driverId} was not found`, 'DRIVER_NOT_FOUND');
  }

  const availableDocumentTypes = new Set(requiredDocuments.map((document) => document.type));
  const missingDocument = requiredOnboardingDocumentTypes.find((documentType) => !availableDocumentTypes.has(documentType));

  if (missingDocument) {
    throw new ConflictError(
      `Driver-ul nu poate fi aprobat fără documentul ${missingDocument}.`,
      'DRIVER_ONBOARDING_DOCUMENTS_INCOMPLETE'
    );
  }

  if (!driver.currentVehicleId) {
    throw new ConflictError('Driver-ul nu poate fi aprobat fără vehicul alocat.', 'DRIVER_ONBOARDING_VEHICLE_MISSING');
  }

  if (driver.onboardingStatus !== DriverOnboardingStatus.PENDING_REVIEW) {
    throw new ConflictError(
      'Driver-ul nu este în etapa de revizie finală.',
      'DRIVER_ONBOARDING_REVIEW_NOT_READY'
    );
  }
};

export const isOnboardingDriverDocumentType = (value: string) => onboardingDocumentTypes.has(value);

export const createDriverOnboardingUseCase = () => ({
  async createDriverAccount(payload: DriverOnboardingCreateInput) {
    const parsedPayload = driverOnboardingCreateSchema.parse(payload);
    const normalizedFullName = normalizeFullName(parsedPayload);
    const normalizedEmail = parsedPayload.email.trim().toLowerCase();
    const normalizedPhone = parsedPayload.phone.trim();
    const normalizedCnp = parsedPayload.cnp.trim();
    const tempPassword = buildTempPassword();
    const passwordHash = await bcryptPasswordHasherAdapter.hash(tempPassword);

    const duplicateDriver = await prisma.driver.findFirst({
      where: {
        OR: [
          {
            phone: normalizedPhone,
          },
          {
            cnpHash: hashSensitiveValue(normalizedCnp),
          },
          {
            user: {
              email: normalizedEmail,
            },
          },
        ],
      },
      select: {
        id: true,
      },
    });

    if (duplicateDriver) {
      throw new ConflictError('Există deja un șofer cu email, telefon sau CNP identic.', 'DRIVER_ALREADY_EXISTS');
    }

    const driver = await runInTransaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          role: 'DRIVER',
          isActive: false,
        },
        select: {
          id: true,
        },
      });

      const createdDriver = await tx.driver.create({
        data: {
          userId: user.id,
          fullName: normalizedFullName,
          phone: normalizedPhone,
          cnp: encryptSensitiveValue(normalizedCnp),
          cnpHash: hashSensitiveValue(normalizedCnp),
          address: parsedPayload.address.trim(),
          licenseNumber: parsedPayload.licenseNumber.trim(),
          licenseCategory: parsedPayload.licenseCategory.trim(),
          licenseExpiry: new Date(parsedPayload.licenseExpiry),
          hiredAt: parsedPayload.hiredAt ? new Date(parsedPayload.hiredAt) : undefined,
          status: 'OFFLINE',
          onboardingStatus: DriverOnboardingStatus.PENDING_DOCUMENTS,
          onboardingStep: 2,
        },
        include: driverIncludeRelations,
      });

      return mapDriverRecord(createdDriver);
    });

    await emailService.send({
      to: normalizedEmail,
      template: 'driver-welcome',
      vars: {
        firstName: parsedPayload.firstName.trim(),
        fullName: normalizedFullName,
        loginUrl: resolveDriverLoginUrl(),
        tempPassword,
      },
    });

    return driver;
  },

  async uploadDocument(
    driverId: string,
    file: Express.Multer.File,
    payload: Omit<DriverDocumentCreateInput, 'fileName' | 'mimeType' | 'sizeBytes'>
  ) {
    await ensureDriverExists(driverId);

    const validatedFile = validateUploadedFile({
      file,
      ...fileUploadPolicies.driverDocument,
    });
    const parsedPayload = driverDocumentCreateSchema.parse({
      ...payload,
      fileName: validatedFile.fileName,
      mimeType: validatedFile.mimeType,
      sizeBytes: validatedFile.sizeBytes,
    });
    const documentId = randomBytes(8).toString('hex');
    const storageKey = `driver-onboarding-documents/${driverId}/${documentId}-${validatedFile.fileName}`;

    await storageService.uploadFile({
      key: storageKey,
      body: validatedFile.body,
      contentType: validatedFile.mimeType,
    });

    const document = await prisma.driverDocument.create({
      data: {
        driverId,
        type: parsedPayload.documentType as DriverDocumentType,
        fileKey: storageKey,
        fileName: validatedFile.fileName,
        mimeType: validatedFile.mimeType,
        sizeBytes: validatedFile.sizeBytes,
        issuedAt: parsedPayload.issuedAt ? new Date(parsedPayload.issuedAt) : undefined,
        expiresAt: parsedPayload.expiresAt ? new Date(parsedPayload.expiresAt) : undefined,
        notes: parsedPayload.notes?.trim() || undefined,
        status: DocumentStatus.PENDING,
      },
    });

    await updateOnboardingStatusFromDocuments(driverId);

    return {
      id: document.id,
      type: document.type,
      status: document.status,
      fileName: document.fileName,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes ?? undefined,
      issuedAt: document.issuedAt?.toISOString().slice(0, 10),
      expiresAt: document.expiresAt?.toISOString().slice(0, 10),
      notes: document.notes ?? undefined,
      storageKey,
      downloadUrl: `/api/drivers/${driverId}/documents/${document.id}/file`,
      previewUrl: `/api/drivers/${driverId}/documents/${document.id}/preview`,
      uploadedAt: document.uploadedAt.toISOString(),
    };
  },

  async assignVehicle(driverId: string, payload: { vehicleId: string }) {
    const parsedPayload = driverAssignVehicleSchema.parse(payload);

    const driver = await ensureDriverExists(driverId);

    if (
      driver.onboardingStatus !== DriverOnboardingStatus.PENDING_VEHICLE &&
      driver.onboardingStatus !== DriverOnboardingStatus.PENDING_REVIEW
    ) {
      throw new ConflictError(
        'Vehiculul poate fi alocat doar după completarea documentelor obligatorii.',
        'DRIVER_ONBOARDING_VEHICLE_ASSIGNMENT_INVALID'
      );
    }

    const updatedDriver = await runInTransaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({
        where: {
          id: parsedPayload.vehicleId,
        },
        include: {
          drivers: {
            select: {
              id: true,
            },
          },
        },
      });

      if (!vehicle || vehicle.status !== 'ACTIV') {
        throw new ConflictError('Vehiculul selectat nu este disponibil.', 'VEHICLE_NOT_AVAILABLE');
      }

      const assignedDriverId = vehicle.drivers[0]?.id;

      if (assignedDriverId && assignedDriverId !== driverId) {
        throw new ConflictError('Vehiculul este deja alocat altui șofer.', 'VEHICLE_NOT_AVAILABLE');
      }

      const nextDriver = await tx.driver.update({
        where: {
          id: driverId,
        },
        data: {
          currentVehicleId: vehicle.id,
          onboardingStatus: DriverOnboardingStatus.PENDING_REVIEW,
          onboardingStep: 4,
          rejectionReason: null,
        },
        include: driverIncludeRelations,
      });

      return mapDriverRecord(nextDriver);
    });

    await notifyAdminsForReview(updatedDriver);

    return updatedDriver;
  },

  async getOnboardingStatus(driverId: string) {
    const driver = await ensureDriverEntityExists(driverId);
    return buildOnboardingStatusPayload(driver);
  },

  async updateOnboardingDraft(driverId: string, payload: DriverOnboardingUpdateInput) {
    const parsedPayload = driverOnboardingUpdateSchema.parse(payload);
    const driver = await ensureDriverEntityExists(driverId);
    const requestedStep = normalizeRequestedOnboardingStep(parsedPayload.onboardingStep);
    const documentsComplete = hasAllRequiredDocuments(driver);
    const onboardingTransition = resolveOnboardingDraftTransition({
      currentStatus: driver.onboardingStatus,
      requestedStep,
      documentsComplete,
      vehicleAssigned: Boolean(driver.currentVehicleId),
    });
    const currentName = splitFullName(driver.fullName);
    const normalizedEmail = normalizeOptionalText(parsedPayload.email)?.toLowerCase();
    const normalizedPhone = normalizeOptionalText(parsedPayload.phone);
    const normalizedLicenseNumber = normalizeOptionalText(parsedPayload.licenseNumber);
    const normalizedCnp = normalizeOptionalText(parsedPayload.cnp);

    if (normalizedEmail && normalizedEmail !== driver.user.email.toLowerCase()) {
      const duplicateUser = await prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          NOT: {
            id: driver.userId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicateUser) {
        throw new ConflictError('Există deja un utilizator cu această adresă de email.', 'DRIVER_ALREADY_EXISTS');
      }
    }

    if (normalizedPhone && normalizedPhone !== driver.phone) {
      const duplicatePhone = await prisma.driver.findFirst({
        where: {
          phone: normalizedPhone,
          NOT: {
            id: driverId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicatePhone) {
        throw new ConflictError('Există deja un șofer cu acest număr de telefon.', 'DRIVER_ALREADY_EXISTS');
      }
    }

    if (normalizedLicenseNumber && normalizedLicenseNumber !== driver.licenseNumber) {
      const duplicateLicense = await prisma.driver.findFirst({
        where: {
          licenseNumber: normalizedLicenseNumber,
          NOT: {
            id: driverId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicateLicense) {
        throw new ConflictError('Există deja un șofer cu acest permis.', 'DRIVER_ALREADY_EXISTS');
      }
    }

    if (normalizedCnp) {
      const duplicateCnp = await prisma.driver.findFirst({
        where: {
          cnpHash: hashSensitiveValue(normalizedCnp),
          NOT: {
            id: driverId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicateCnp) {
        throw new ConflictError('Există deja un șofer cu acest CNP.', 'DRIVER_ALREADY_EXISTS');
      }
    }

    const updatedDriver = await runInTransaction(async (tx) => {
      if (normalizedEmail && normalizedEmail !== driver.user.email.toLowerCase()) {
        await tx.user.update({
          where: {
            id: driver.userId,
          },
          data: {
            email: normalizedEmail,
          },
        });
      }

      const nextFullName =
        parsedPayload.firstName || parsedPayload.lastName
          ? normalizeFullName({
              firstName: parsedPayload.firstName?.trim() || currentName.firstName,
              lastName: parsedPayload.lastName?.trim() || currentName.lastName || currentName.firstName,
            })
          : driver.fullName;

      const nextDriver = await tx.driver.update({
        where: {
          id: driverId,
        },
        data: {
          fullName: nextFullName,
          phone: normalizedPhone ?? undefined,
          cnp: normalizedCnp ? encryptSensitiveValue(normalizedCnp) : undefined,
          cnpHash: normalizedCnp ? hashSensitiveValue(normalizedCnp) : undefined,
          address: parsedPayload.address?.trim(),
          licenseNumber: normalizedLicenseNumber ?? undefined,
          licenseCategory: normalizeOptionalText(parsedPayload.licenseCategory),
          licenseExpiry: parsedPayload.licenseExpiry ? new Date(parsedPayload.licenseExpiry) : undefined,
          hiredAt: parsedPayload.hiredAt?.trim() ? new Date(parsedPayload.hiredAt) : parsedPayload.hiredAt === '' ? null : undefined,
          ...(onboardingTransition ?? {}),
        },
        include: driverIncludeRelations,
      });

      return mapDriverRecord(nextDriver);
    });

    return updatedDriver;
  },

  async activateDriver(driverId: string, adminId: string) {
    const driver = await ensureDriverEntityExists(driverId);
    const documentsComplete = hasAllRequiredDocuments(driver);
    const vehicleAssigned = Boolean(driver.currentVehicleId);
    const now = new Date();
    const shouldPromoteToApproved = driver.onboardingStatus !== DriverOnboardingStatus.APPROVED;

    if (shouldPromoteToApproved && (!documentsComplete || !vehicleAssigned)) {
      throw new ConflictError(
        'Șoferul nu poate fi activat fără documente complete și vehicul alocat.',
        'DRIVER_ONBOARDING_NOT_READY'
      );
    }

    const updatedDriver = await runInTransaction(async (tx) => {
      await tx.user.update({
        where: {
          id: driver.userId,
        },
        data: {
          isActive: true,
        },
      });

      if (shouldPromoteToApproved) {
        await approveDocumentsForDriver(driverId, adminId, now, tx);
      }

      const nextDriver = await tx.driver.update({
        where: {
          id: driverId,
        },
        data: {
          onboardingStatus: DriverOnboardingStatus.APPROVED,
          onboardingStep: 4,
          rejectionReason: null,
          activatedAt: now,
          activatedBy: adminId,
          status: 'OFFLINE',
        },
        include: driverIncludeRelations,
      });

      return mapDriverRecord(nextDriver);
    });

    if (shouldPromoteToApproved && driver.user.email) {
      await emailService.send({
        to: driver.user.email,
        template: 'driver-approved',
        vars: {
          firstName: splitFullName(driver.fullName).firstName,
          loginUrl: resolveDriverLoginUrl(),
        },
      });
    }

    return updatedDriver;
  },

  async deactivateDriver(driverId: string) {
    const driver = await ensureDriverEntityExists(driverId);
    await assertDriverHasNoActiveRides(driverId);

    const updatedDriver = await runInTransaction(async (tx) => {
      await tx.user.update({
        where: {
          id: driver.userId,
        },
        data: {
          isActive: false,
        },
      });

      const nextDriver = await tx.driver.update({
        where: {
          id: driverId,
        },
        data: {
          status: 'SUSPENDAT',
        },
        include: driverIncludeRelations,
      });

      return mapDriverRecord(nextDriver);
    });

    return updatedDriver;
  },

  async softDeleteDriver(driverId: string) {
    const driver = await ensureDriverEntityExists(driverId);
    await assertDriverHasNoActiveRides(driverId);
    const archivedToken = `archived-${driverId}`;

    const updatedDriver = await runInTransaction(async (tx) => {
      await tx.user.update({
        where: {
          id: driver.userId,
        },
        data: {
          isActive: false,
          email: buildArchivedEmail(driverId, driver.user.email),
        },
      });

      const nextDriver = await tx.driver.update({
        where: {
          id: driverId,
        },
        data: {
          fullName: driver.fullName.startsWith('[ARHIVAT]') ? driver.fullName : `[ARHIVAT] ${driver.fullName}`,
          phone: buildArchivedPhone(driverId),
          cnp: encryptSensitiveValue(archivedToken),
          cnpHash: hashSensitiveValue(archivedToken),
          licenseNumber: buildArchivedLicenseNumber(driverId),
          status: 'SUSPENDAT',
          currentVehicleId: null,
        },
        include: driverIncludeRelations,
      });

      return mapDriverRecord(nextDriver);
    });

    return updatedDriver;
  },

  async reviewDriver(
    driverId: string,
    adminId: string,
    payload: DriverOnboardingReviewInput
  ) {
    const parsedPayload = driverOnboardingReviewSchema.parse(payload);
    const driver = await ensureDriverExists(driverId);
    const now = new Date();

    if (parsedPayload.decision === 'APPROVE') {
      await assertDriverReadyForApproval(driverId);

      await runInTransaction(async (tx) => {
        await tx.driver.update({
          where: {
            id: driverId,
          },
          data: {
            onboardingStatus: DriverOnboardingStatus.APPROVED,
            onboardingStep: 4,
            rejectionReason: null,
            activatedAt: now,
            activatedBy: adminId,
            status: 'OFFLINE',
          },
        });

        await tx.user.update({
          where: {
            id: driver.userId,
          },
          data: {
            isActive: true,
          },
        });

        await approveDocumentsForDriver(driverId, adminId, now, tx);
      });

      if (!driver.email) {
        throw new ForbiddenError('Driver-ul nu are adresă de email asociată.', 'DRIVER_EMAIL_MISSING');
      }

      await emailService.send({
        to: driver.email,
        template: 'driver-approved',
        vars: {
          firstName: driver.firstName ?? driver.fullName,
          loginUrl: resolveDriverLoginUrl(),
        },
      });

      return { ok: true as const };
    }

    await runInTransaction(async (tx) => {
      await tx.driver.update({
        where: {
          id: driverId,
        },
        data: {
          onboardingStatus: DriverOnboardingStatus.REJECTED,
          onboardingStep: 4,
          rejectionReason: parsedPayload.rejectionReason?.trim() || null,
          activatedAt: null,
          activatedBy: null,
          status: 'OFFLINE',
        },
      });

      await tx.user.update({
        where: {
          id: driver.userId,
        },
        data: {
          isActive: false,
        },
      });

      await rejectPendingDocumentsForDriver(driverId, adminId, parsedPayload.rejectionReason!.trim(), now, tx);
    });

    if (!driver.email) {
      throw new ForbiddenError('Driver-ul nu are adresă de email asociată.', 'DRIVER_EMAIL_MISSING');
    }

    await emailService.send({
      to: driver.email,
      template: 'driver-rejected',
      vars: {
        firstName: driver.firstName ?? driver.fullName,
        reason: parsedPayload.rejectionReason?.trim(),
      },
    });

    return { ok: true as const };
  },

  async listPendingReview() {
    return getPendingReviewDrivers();
  },
});

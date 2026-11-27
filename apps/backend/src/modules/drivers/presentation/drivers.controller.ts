import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { DRIVER_STATUSES } from '@taxi/shared';
import { z } from 'zod';
import { prisma } from '@/config/database';
import { dispatchAutoAssignmentService } from '@/modules/dispatch/application/services/auto-assignment.service';
import { createAddDriverDocumentUseCase } from '@/modules/drivers/application/use-cases/add-driver-document.use-case';
import {
  createDriverOnboardingUseCase,
  isOnboardingDriverDocumentType,
} from '@/modules/drivers/application/use-cases/onboard-driver.use-case';
import { createSetDriverAvatarUseCase } from '@/modules/drivers/application/use-cases/set-driver-avatar.use-case';
import { createGetDriverByIdQuery } from '@/modules/drivers/application/queries/get-driver-by-id.query';
import { createGetDriverRidesQuery } from '@/modules/drivers/application/queries/get-driver-rides.query';
import { createGetDriverStatsQuery } from '@/modules/drivers/application/queries/get-driver-stats.query';
import { createListDriversQuery } from '@/modules/drivers/application/queries/list-drivers.query';
import { createSetDriverAvailabilityUseCase } from '@/modules/drivers/application/use-cases/set-driver-availability.use-case';
import { createSetDriverVehicleUseCase } from '@/modules/drivers/application/use-cases/set-driver-vehicle.use-case';
import { createUpdateDriverUseCase } from '@/modules/drivers/application/use-cases/update-driver.use-case';
import { rideRatingService } from '@/modules/rides/application/services/ride-rating.service';
import { driverAvatarCreateSchema, driverCreateSchema, driverDocumentCreateSchema } from '@/modules/drivers/drivers.validator';
import { driverWriteTransactionAdapter } from '@/modules/drivers/infrastructure/repositories/driver-write.transaction';
import { driverRepositoryAdapter } from '@/modules/drivers/infrastructure/repositories/drivers.repository.adapter';
import { driverRideReadRepositoryAdapter } from '@/modules/drivers/infrastructure/repositories/ride-read.repository.adapter';
import { driversRepository } from '@/repositories/drivers.repository';
import { driverIncludeRelations, mapDriverRecord } from '@/repositories/mappers';
import { pdfService } from '@/services/pdf.service';
import { storageService } from '@/services/storage.service';
import { UnauthorizedError } from '@/shared/domain/domain.error';
import { logger } from '@/utils/logger';
import {
  detectSupportedFileMimeType,
  fileUploadPolicies,
  resolveDownloadFileName,
  sendStoredFileAsAttachment,
  validateUploadedFile,
} from '@/shared/files/uploaded-file';

const availabilitySchema = z.object({
  status: z.enum(DRIVER_STATUSES),
});

const setVehicleSchema = z.object({
  vehicleId: z.string().uuid().optional().nullable(),
});

const driverOnboardingUpdateSchema = z.object({
  firstName: z.string().min(2).optional(),
  lastName: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(10).optional(),
  cnp: z.string().length(13).optional(),
  address: z.string().min(5).optional(),
  licenseNumber: z.string().min(5).optional(),
  licenseCategory: z.string().min(1).optional(),
  licenseExpiry: z.string().min(1).optional(),
  hiredAt: z.string().optional(),
  onboardingStep: z.coerce.number().int().min(1).max(4).optional(),
});

const listDriversQuery = createListDriversQuery(driverRepositoryAdapter);
const getDriverByIdQuery = createGetDriverByIdQuery(driverRepositoryAdapter);
const getDriverRidesQuery = createGetDriverRidesQuery({
  driverRepository: driverRepositoryAdapter,
  rideReadRepository: driverRideReadRepositoryAdapter,
});
const getDriverStatsQuery = createGetDriverStatsQuery(driverRepositoryAdapter);
const updateDriverUseCase = createUpdateDriverUseCase(driverRepositoryAdapter, driverWriteTransactionAdapter);
const setDriverVehicleUseCase = createSetDriverVehicleUseCase(driverRepositoryAdapter, driverWriteTransactionAdapter);
const setDriverAvatarUseCase = createSetDriverAvatarUseCase(driverRepositoryAdapter, driverWriteTransactionAdapter);
const addDriverDocumentUseCase = createAddDriverDocumentUseCase(driverRepositoryAdapter, driverWriteTransactionAdapter);
const setDriverAvailabilityUseCase = createSetDriverAvailabilityUseCase(
  driverRepositoryAdapter,
  driverWriteTransactionAdapter
);
const driverOnboardingUseCase = createDriverOnboardingUseCase();

const sanitizeFileName = (fileName: string) => {
  const sanitized = fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return sanitized || 'document';
};

const requireAuthenticatedUserId = (request: Request) => {
  if (!request.user?.id) {
    throw new UnauthorizedError();
  }

  return request.user.id;
};

const resolveRequestedDriverDocumentType = (request: Request) => {
  const documentTypeValue =
    typeof request.body?.documentType === 'string'
      ? request.body.documentType
      : typeof request.body?.type === 'string'
        ? request.body.type
        : '';

  return documentTypeValue.trim();
};

const unwrap = <T>(result: { ok: boolean; value?: T; error?: Error }) => {
  if (!result.ok) {
    throw result.error;
  }

  return result.value as T;
};

export const driversController = {
  async onboard(request: Request, response: Response, next: NextFunction) {
    try {
      response.status(201).json({
        data: await driverOnboardingUseCase.createDriverAccount(request.body),
      });
    } catch (error) {
      next(error);
    }
  },

  async onboardingStatus(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.getOnboardingStatus(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async updateOnboarding(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.updateOnboardingDraft(
          request.params.id,
          driverOnboardingUpdateSchema.parse(request.body)
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async activate(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.activateDriver(request.params.id, requireAuthenticatedUserId(request)),
      });
    } catch (error) {
      next(error);
    }
  },

  async deactivate(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.deactivateDriver(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async remove(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.softDeleteDriver(request.params.id),
      });
    } catch (error) {
      next(error);
    }
  },

  async list(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await listDriversQuery.execute(Number(request.query.page ?? 1), Number(request.query.pageSize ?? 10)),
      });
    } catch (error) {
      next(error);
    }
  },

  async available(_request: Request, response: Response, next: NextFunction) {
    try {
      const drivers = await prisma.driver.findMany({
        where: {
          status: 'DISPONIBIL',
          user: {
            is: {
              isActive: true,
            },
          },
          currentVehicle: {
            is: {
              status: 'ACTIV',
            },
          },
        },
        orderBy: {
          fullName: 'asc',
        },
        include: driverIncludeRelations,
      });

      response.json({
        data: drivers.map(mapDriverRecord),
      });
    } catch (error) {
      next(error);
    }
  },

  async reportPdf(_request: Request, response: Response, next: NextFunction) {
    try {
      const drivers = await driversRepository.findAll();
      const pdfBuffer = await pdfService.generateDriversReport('Raport șoferi', drivers);
      const fileName = `raport-soferi-${new Date().toISOString().slice(0, 10)}.pdf`;

      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      response.send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  },

  async driverReportPdf(request: Request, response: Response, next: NextFunction) {
    try {
      const driver = await getDriverByIdQuery.execute(request.params.id);

      if (!driver) {
        response.status(404).json({ message: 'Driver not found' });
        return;
      }

      const pdfBuffer = await pdfService.generateDriverProfileReport(`Fișă șofer - ${driver.fullName}`, driver);
      const fileName = `fisa-sofer-${sanitizeFileName(driver.fullName)}-${new Date().toISOString().slice(0, 10)}.pdf`;

      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      response.send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  },

  async getById(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getDriverByIdQuery.execute(request.params.id) });
    } catch (error) {
      next(error);
    }
  },

  async ratings(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await rideRatingService.listDriverRatings(request.params.id) });
    } catch (error) {
      next(error);
    }
  },

  async ratingSummary(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await rideRatingService.getDriverRatingSummary(request.params.id) });
    } catch (error) {
      next(error);
    }
  },

  async update(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = driverCreateSchema.partial().parse(request.body);
      response.json({ data: unwrap(await updateDriverUseCase.execute(request.params.id, payload)) });
    } catch (error) {
      next(error);
    }
  },

  async rides(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: unwrap(await getDriverRidesQuery.execute(request.params.id)) });
    } catch (error) {
      next(error);
    }
  },

  async stats(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: unwrap(await getDriverStatsQuery.execute(request.params.id)) });
    } catch (error) {
      next(error);
    }
  },

  async setAvatar(request: Request, response: Response, next: NextFunction) {
    try {
      if (!request.file) {
        response.status(400).json({ message: 'Fișierul avatarului este obligatoriu.' });
        return;
      }

      const avatarFile = validateUploadedFile({
        file: request.file,
        ...fileUploadPolicies.driverAvatar,
      });
      const payload = driverAvatarCreateSchema.parse({
        fileName: avatarFile.fileName,
        mimeType: avatarFile.mimeType,
        sizeBytes: avatarFile.sizeBytes,
      });
      const avatarId = randomUUID();
      const storageKey = `driver-avatars/${request.params.id}/${avatarId}-${avatarFile.fileName}`;

      await storageService.uploadFile({
        key: storageKey,
        body: avatarFile.body,
        contentType: avatarFile.mimeType,
      });

      response.status(201).json({
        data: unwrap(
          await setDriverAvatarUseCase.execute(request.params.id, {
            ...payload,
            fileName: avatarFile.fileName,
            mimeType: avatarFile.mimeType,
            sizeBytes: avatarFile.sizeBytes,
            storageKey,
            downloadUrl: `/api/drivers/${request.params.id}/avatar/file`,
          })
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async downloadAvatar(request: Request, response: Response, next: NextFunction) {
    try {
      const driver = await getDriverByIdQuery.execute(request.params.id);

      if (!driver) {
        response.status(404).json({ message: 'Driver not found' });
        return;
      }

      if (!driver.avatar?.storageKey) {
        response.status(404).json({ message: 'Driver avatar file not found' });
        return;
      }

      const file = await storageService.downloadFile(driver.avatar.storageKey);
      sendStoredFileAsAttachment({
        response,
        body: file.body,
        fileName: driver.avatar.fileName,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Stored file not found') {
        response.status(404).json({ message: 'Driver avatar file not found' });
        return;
      }

      next(error);
    }
  },

  async addDocument(request: Request, response: Response, next: NextFunction) {
    try {
      if (!request.file) {
        response.status(400).json({ message: 'Fișierul documentului este obligatoriu.' });
        return;
      }

      const requestedDocumentType = resolveRequestedDriverDocumentType(request);

      if (requestedDocumentType && isOnboardingDriverDocumentType(requestedDocumentType)) {
        response.status(201).json({
          data: await driverOnboardingUseCase.uploadDocument(request.params.id, request.file, {
            documentType: requestedDocumentType as never,
            issuedAt: typeof request.body?.issuedAt === 'string' ? request.body.issuedAt : undefined,
            expiresAt: typeof request.body?.expiresAt === 'string' ? request.body.expiresAt : undefined,
            notes: typeof request.body?.notes === 'string' ? request.body.notes : undefined,
          }),
        });
        return;
      }

      const documentId = randomUUID();
      const documentFile = validateUploadedFile({
        file: request.file,
        ...fileUploadPolicies.driverDocument,
      });
      const payload = driverDocumentCreateSchema.parse({
        ...request.body,
        documentType: requestedDocumentType || request.body?.documentType,
        fileName: documentFile.fileName,
        mimeType: documentFile.mimeType,
        sizeBytes: documentFile.sizeBytes,
      });
      const storageKey = `driver-documents/${request.params.id}/${documentId}-${documentFile.fileName}`;

      await storageService.uploadFile({
        key: storageKey,
        body: documentFile.body,
        contentType: documentFile.mimeType,
      });

      response.status(201).json({
        data: unwrap(
          await addDriverDocumentUseCase.execute(request.params.id, {
            ...payload,
            documentId,
            fileName: documentFile.fileName,
            mimeType: documentFile.mimeType,
            sizeBytes: documentFile.sizeBytes,
            storageKey,
            downloadUrl: `/api/drivers/${request.params.id}/documents/${documentId}/file`,
          })
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async downloadDocument(request: Request, response: Response, next: NextFunction) {
    try {
      const driver = await getDriverByIdQuery.execute(request.params.id);

      if (!driver) {
        response.status(404).json({ message: 'Driver not found' });
        return;
      }

      const document = driver.documents?.find((entry) => entry.id === request.params.documentId);

      if (!document?.storageKey) {
        response.status(404).json({ message: 'Driver document file not found' });
        return;
      }

      const file = await storageService.downloadFile(document.storageKey);
      sendStoredFileAsAttachment({
        response,
        body: file.body,
        fileName: document.fileName,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Stored file not found') {
        response.status(404).json({ message: 'Driver document file not found' });
        return;
      }

      next(error);
    }
  },

  async previewDocument(request: Request, response: Response, next: NextFunction) {
    try {
      const driver = await getDriverByIdQuery.execute(request.params.id);

      if (!driver) {
        response.status(404).json({ message: 'Driver not found' });
        return;
      }

      const document = driver.documents?.find((entry) => entry.id === request.params.documentId);

      if (!document?.storageKey) {
        response.status(404).json({ message: 'Driver document file not found' });
        return;
      }

      const file = await storageService.downloadFile(document.storageKey);
      const detectedMimeType = detectSupportedFileMimeType(file.body);

      response.setHeader('Content-Type', detectedMimeType ?? file.contentType ?? 'application/octet-stream');
      response.setHeader(
        'Content-Disposition',
        `inline; filename="${resolveDownloadFileName(document.fileName, detectedMimeType)}"`
      );
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.send(file.body);
    } catch (error) {
      if (error instanceof Error && error.message === 'Stored file not found') {
        response.status(404).json({ message: 'Driver document file not found' });
        return;
      }

      next(error);
    }
  },

  async setVehicle(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = setVehicleSchema.parse(request.body);
      response.json({
        data: unwrap(await setDriverVehicleUseCase.execute(request.params.id, payload.vehicleId ?? undefined)),
      });
    } catch (error) {
      next(error);
    }
  },

  async assignVehicleForOnboarding(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.assignVehicle(request.params.id, request.body),
      });
    } catch (error) {
      next(error);
    }
  },

  async review(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.reviewDriver(request.params.id, request.user!.id, request.body),
      });
    } catch (error) {
      next(error);
    }
  },

  async pendingReview(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await driverOnboardingUseCase.listPendingReview(),
      });
    } catch (error) {
      next(error);
    }
  },

  async setAvailability(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = availabilitySchema.parse(request.body);
      const driver = unwrap(await setDriverAvailabilityUseCase.execute(request.params.id, payload.status));

      if (payload.status === 'DISPONIBIL') {
        try {
          await dispatchAutoAssignmentService.assignOldestPendingRide();
        } catch (error) {
          logger.error('Auto-assignment failed after driver availability update', {
            driverId: request.params.id,
            error,
          });
        }
      }

      response.json({ data: driver });
    } catch (error) {
      next(error);
    }
  },
};

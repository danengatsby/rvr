import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { vehicleCreateSchema, vehicleDocumentCreateSchema } from '@/modules/fleet/fleet.validator';
import { createGetExpiringVehiclesQuery } from '@/modules/fleet/application/queries/get-expiring-vehicles.query';
import { createGetFleetStatsQuery } from '@/modules/fleet/application/queries/get-fleet-stats.query';
import { createGetVehicleByIdQuery } from '@/modules/fleet/application/queries/get-vehicle-by-id.query';
import { createListVehiclesQuery } from '@/modules/fleet/application/queries/list-vehicles.query';
import { createAddVehicleDocumentUseCase } from '@/modules/fleet/application/use-cases/add-vehicle-document.use-case';
import { createCreateVehicleUseCase } from '@/modules/fleet/application/use-cases/create-vehicle.use-case';
import { createSoftDeleteVehicleUseCase } from '@/modules/fleet/application/use-cases/soft-delete-vehicle.use-case';
import { createUpdateVehicleUseCase } from '@/modules/fleet/application/use-cases/update-vehicle.use-case';
import { fleetWriteTransactionAdapter } from '@/modules/fleet/infrastructure/repositories/fleet-write.transaction';
import { fleetRepositoryAdapter } from '@/modules/fleet/infrastructure/repositories/vehicles.repository.adapter';
import { pdfService } from '@/services/pdf.service';
import { storageService } from '@/services/storage.service';
import {
  detectSupportedFileMimeType,
  fileUploadPolicies,
  sendStoredFileAsAttachment,
  validateUploadedFile,
} from '@/shared/files/uploaded-file';

const listVehiclesQuery = createListVehiclesQuery(fleetRepositoryAdapter);
const getVehicleByIdQuery = createGetVehicleByIdQuery(fleetRepositoryAdapter);
const getExpiringVehiclesQuery = createGetExpiringVehiclesQuery(fleetRepositoryAdapter);
const getFleetStatsQuery = createGetFleetStatsQuery(fleetRepositoryAdapter);
const addVehicleDocumentUseCase = createAddVehicleDocumentUseCase(fleetRepositoryAdapter, fleetWriteTransactionAdapter);
const createVehicleUseCase = createCreateVehicleUseCase(fleetWriteTransactionAdapter);
const updateVehicleUseCase = createUpdateVehicleUseCase(fleetRepositoryAdapter, fleetWriteTransactionAdapter);
const softDeleteVehicleUseCase = createSoftDeleteVehicleUseCase(fleetRepositoryAdapter, fleetWriteTransactionAdapter);

const sanitizeFileName = (fileName: string) => {
  const sanitized = fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return sanitized || 'document';
};

const unwrap = <T>(result: { ok: boolean; value?: T; error?: Error }) => {
  if (!result.ok) {
    throw result.error;
  }

  return result.value as T;
};

export const fleetController = {
  async list(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({
        data: await listVehiclesQuery.execute(Number(request.query.page ?? 1), Number(request.query.pageSize ?? 10)),
      });
    } catch (error) {
      next(error);
    }
  },

  async create(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = vehicleCreateSchema.parse(request.body);
      response.status(201).json({ data: await createVehicleUseCase.execute(payload) });
    } catch (error) {
      next(error);
    }
  },

  async reportPdf(_request: Request, response: Response, next: NextFunction) {
    try {
      const vehicles = await fleetRepositoryAdapter.findAll();
      const pdfBuffer = await pdfService.generateFleetReport('Raport flotă auto', vehicles);
      const fileName = `raport-flota-${new Date().toISOString().slice(0, 10)}.pdf`;

      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      response.send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  },

  async vehicleReportPdf(request: Request, response: Response, next: NextFunction) {
    try {
      const vehicle = await getVehicleByIdQuery.execute(request.params.id);

      if (!vehicle) {
        response.status(404).json({ message: 'Vehicle not found' });
        return;
      }

      const imageAttachments: Array<{
        title: string;
        fileName: string;
        mimeType: string;
        body: Buffer;
        uploadedAt?: string;
      }> = [];
      const attachmentNotes: string[] = [];

      for (const document of vehicle.documents ?? []) {
        if (!document.storageKey) {
          attachmentNotes.push(`${document.type} • ${document.fileName}: nu are fișier salvat în storage.`);
          continue;
        }

        try {
          const storedFile = await storageService.downloadFile(document.storageKey);
          const detectedMimeType = detectSupportedFileMimeType(storedFile.body);

          if (!detectedMimeType) {
            attachmentNotes.push(`${document.type} • ${document.fileName}: tipul fișierului nu a putut fi verificat.`);
            continue;
          }

          if (detectedMimeType !== 'image/jpeg' && detectedMimeType !== 'image/png') {
            attachmentNotes.push(`${document.type} • ${document.fileName}: formatul ${detectedMimeType} nu poate fi randat direct în PDF.`);
            continue;
          }

          imageAttachments.push({
            title: document.type,
            fileName: document.fileName,
            mimeType: detectedMimeType,
            body: storedFile.body,
            uploadedAt: document.uploadedAt,
          });
        } catch {
          attachmentNotes.push(`${document.type} • ${document.fileName}: fișierul atașat nu a putut fi citit din storage.`);
        }
      }

      const pdfBuffer = await pdfService.generateVehicleReport(
        `Raport vehicul ${vehicle.plateNumber}`,
        vehicle,
        imageAttachments,
        attachmentNotes
      );
      const fileName = `raport-${sanitizeFileName(vehicle.plateNumber)}-${new Date().toISOString().slice(0, 10)}.pdf`;

      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      response.send(pdfBuffer);
    } catch (error) {
      next(error);
    }
  },

  async getById(request: Request, response: Response, next: NextFunction) {
    try {
      const vehicle = await getVehicleByIdQuery.execute(request.params.id);

      if (!vehicle) {
        response.status(404).json({ message: 'Vehicle not found' });
        return;
      }

      response.json({ data: vehicle });
    } catch (error) {
      next(error);
    }
  },

  async update(request: Request, response: Response, next: NextFunction) {
    try {
      const payload = vehicleCreateSchema.partial().parse(request.body);
      response.json({
        data: unwrap(await updateVehicleUseCase.execute(request.params.id, payload)),
      });
    } catch (error) {
      next(error);
    }
  },

  async addDocument(request: Request, response: Response, next: NextFunction) {
    try {
      if (!request.file) {
        response.status(400).json({ message: 'Fișierul documentului este obligatoriu.' });
        return;
      }

      const documentId = randomUUID();
      const documentFile = validateUploadedFile({
        file: request.file,
        ...fileUploadPolicies.vehicleDocument,
      });
      const payload = vehicleDocumentCreateSchema.parse({
        ...request.body,
        fileName: documentFile.fileName,
        mimeType: documentFile.mimeType,
        sizeBytes: documentFile.sizeBytes,
      });
      const storageKey = `vehicle-documents/${request.params.id}/${documentId}-${documentFile.fileName}`;

      await storageService.uploadFile({
        key: storageKey,
        body: documentFile.body,
        contentType: documentFile.mimeType,
      });

      response.status(201).json({
        data: unwrap(
          await addVehicleDocumentUseCase.execute(request.params.id, {
            ...payload,
            documentId,
            fileName: documentFile.fileName,
            mimeType: documentFile.mimeType,
            sizeBytes: documentFile.sizeBytes,
            storageKey,
            downloadUrl: `/api/vehicles/${request.params.id}/documents/${documentId}/file`,
          })
        ),
      });
    } catch (error) {
      next(error);
    }
  },

  async downloadDocument(request: Request, response: Response, next: NextFunction) {
    try {
      const vehicle = await getVehicleByIdQuery.execute(request.params.id);

      if (!vehicle) {
        response.status(404).json({ message: 'Vehicle not found' });
        return;
      }

      const document = vehicle.documents?.find((entry) => entry.id === request.params.documentId);

      if (!document?.storageKey) {
        response.status(404).json({ message: 'Vehicle document file not found' });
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
        response.status(404).json({ message: 'Vehicle document file not found' });
        return;
      }

      next(error);
    }
  },

  async remove(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: unwrap(await softDeleteVehicleUseCase.execute(request.params.id)) });
    } catch (error) {
      next(error);
    }
  },

  async expiring(request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getExpiringVehiclesQuery.execute(Number(request.query.withinDays ?? 30)) });
    } catch (error) {
      next(error);
    }
  },

  async stats(_request: Request, response: Response, next: NextFunction) {
    try {
      response.json({ data: await getFleetStatsQuery.execute() });
    } catch (error) {
      next(error);
    }
  },
};

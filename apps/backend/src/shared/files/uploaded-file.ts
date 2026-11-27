import type { Response } from 'express';
import {
  DRIVER_AVATAR_MIME_TYPES,
  DRIVER_DOCUMENT_MIME_TYPES,
  VEHICLE_DOCUMENT_MIME_TYPES,
} from '@taxi/shared';
import { UnprocessableEntityError } from '@/shared/domain/domain.error';

export const SUPPORTED_FILE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const FILE_PREVIEW_MIME_TYPES = ['image/jpeg', 'image/png'] as const;

export type SupportedFileMimeType = (typeof SUPPORTED_FILE_MIME_TYPES)[number];

export const fileUploadPolicies = {
  driverAvatar: {
    allowedMimeTypes: DRIVER_AVATAR_MIME_TYPES,
    label: 'Avatarul șoferului',
    fallbackFileName: 'avatar',
  },
  driverDocument: {
    allowedMimeTypes: DRIVER_DOCUMENT_MIME_TYPES,
    label: 'Documentul șoferului',
    fallbackFileName: 'document-sofer',
  },
  vehicleDocument: {
    allowedMimeTypes: VEHICLE_DOCUMENT_MIME_TYPES,
    label: 'Documentul vehiculului',
    fallbackFileName: 'document-vehicul',
  },
} as const satisfies Record<
  string,
  {
    allowedMimeTypes: readonly SupportedFileMimeType[];
    label: string;
    fallbackFileName: string;
  }
>;

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);

const MIME_EXTENSION_MAP: Record<SupportedFileMimeType, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MIME_LABEL_MAP: Record<SupportedFileMimeType, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
};

const startsWithBuffer = (value: Buffer, signature: Buffer) =>
  value.length >= signature.length && value.subarray(0, signature.length).equals(signature);

const sanitizeFileName = (fileName: string) => {
  const sanitized = fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return sanitized || 'document';
};

const removeFileExtension = (fileName: string) => fileName.replace(/\.[^.]+$/, '');

const buildAllowedMimeTypeLabel = (allowedMimeTypes: readonly SupportedFileMimeType[]) =>
  allowedMimeTypes.map((mimeType) => MIME_LABEL_MAP[mimeType]).join(', ');

const isAllowedMimeType = <AllowedMimeType extends SupportedFileMimeType>(
  detectedMimeType: SupportedFileMimeType,
  allowedMimeTypes: readonly AllowedMimeType[]
): detectedMimeType is AllowedMimeType =>
  (allowedMimeTypes as readonly SupportedFileMimeType[]).includes(detectedMimeType);

export const detectSupportedFileMimeType = (body: Buffer): SupportedFileMimeType | null => {
  if (body.length === 0) {
    return null;
  }

  if (startsWithBuffer(body, PDF_SIGNATURE)) {
    return 'application/pdf';
  }

  if (startsWithBuffer(body, PNG_SIGNATURE)) {
    return 'image/png';
  }

  if (startsWithBuffer(body, JPEG_START)) {
    return 'image/jpeg';
  }

  if (
    body.length >= 12 &&
    body.subarray(0, 4).toString('ascii') === 'RIFF' &&
    body.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
};

export const normalizeStoredFileName = (
  fileName: string,
  mimeType: SupportedFileMimeType,
  fallbackBaseName = 'document'
) => {
  const sanitizedBaseName = removeFileExtension(sanitizeFileName(fileName)) || fallbackBaseName;
  return `${sanitizedBaseName}${MIME_EXTENSION_MAP[mimeType]}`;
};

export const resolveDownloadFileName = (fileName: string, mimeType: SupportedFileMimeType | null) => {
  if (mimeType) {
    return normalizeStoredFileName(fileName, mimeType);
  }

  const sanitizedBaseName = removeFileExtension(sanitizeFileName(fileName)) || 'download';
  return `${sanitizedBaseName}.bin`;
};

export const validateUploadedFile = <AllowedMimeType extends SupportedFileMimeType>({
  file,
  allowedMimeTypes,
  label,
  fallbackFileName,
}: {
  file: Express.Multer.File;
  allowedMimeTypes: readonly AllowedMimeType[];
  label: string;
  fallbackFileName: string;
}) => {
  if (file.size <= 0 || file.buffer.length === 0) {
    throw new UnprocessableEntityError(`${label} este gol.`, 'UPLOAD_FILE_EMPTY');
  }

  const detectedMimeType = detectSupportedFileMimeType(file.buffer);

  if (!detectedMimeType) {
    throw new UnprocessableEntityError(
      `${label} trebuie să fie un fișier valid de tip ${buildAllowedMimeTypeLabel(allowedMimeTypes)}.`,
      'UPLOAD_FILE_TYPE_UNSUPPORTED'
    );
  }

  if (!isAllowedMimeType(detectedMimeType, allowedMimeTypes)) {
    throw new UnprocessableEntityError(
      `${label} are un tip nepermis. Sunt acceptate doar ${buildAllowedMimeTypeLabel(allowedMimeTypes)}.`,
      'UPLOAD_FILE_TYPE_NOT_ALLOWED'
    );
  }

  return {
    body: file.buffer,
    fileName: normalizeStoredFileName(file.originalname, detectedMimeType, fallbackFileName),
    mimeType: detectedMimeType,
    sizeBytes: file.size,
  };
};

export const sendStoredFileAsAttachment = ({
  response,
  body,
  fileName,
}: {
  response: Response;
  body: Buffer;
  fileName: string;
}) => {
  const detectedMimeType = detectSupportedFileMimeType(body);
  const downloadFileName = resolveDownloadFileName(fileName, detectedMimeType);

  response.setHeader('Content-Type', detectedMimeType ?? 'application/octet-stream');
  response.setHeader('Content-Disposition', `attachment; filename="${downloadFileName}"`);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.send(body);
};

import PDFDocument from 'pdfkit';
import { DocumentStatus, Prisma, PrismaClient } from '@prisma/client';
import { Buffer } from 'node:buffer';
import { env } from '../src/config/env';
import { storageService } from '../src/services/storage.service';
import { seedIds } from './seed';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: env.DATABASE_URL,
    },
  },
});

const demoAvatarPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==',
  'base64'
);

const demoDriverIds = [
  seedIds.driver1,
  seedIds.driver2,
  seedIds.driver3,
  seedIds.driver4,
  seedIds.driver5,
  seedIds.driver6,
  seedIds.driver7,
];

type DemoDriver = {
  id: string;
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseExpiry: Date;
  hiredAt: Date | null;
  organizationId: string | null;
};

type DemoDocumentBlueprint = {
  idSuffix: string;
  type: 'BULETIN' | 'PERMIS_FATA' | 'ATESTAT' | 'FISA_MEDICALA';
  fileName: string;
  issuedAt?: string;
  expiresAt?: string;
  notes: string;
  title: string;
};

const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const toPdfBuffer = async (title: string, lines: string[]) =>
  new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: title,
        Author: 'Taxi Platform',
      },
    });
    const chunks: Buffer[] = [];

    document.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);

    document.fontSize(22).fillColor('#0f172a').text(title);
    document.moveDown(0.5);
    document.fontSize(10).fillColor('#64748b').text('Document demo generat automat pentru mediul de prezentare.');
    document.moveDown();

    for (const line of lines) {
      document.fontSize(12).fillColor('#0f172a').text(line, {
        lineGap: 4,
      });
      document.moveDown(0.35);
    }

    document.moveDown();
    document.fontSize(10).fillColor('#64748b').text(`Generat la: ${new Date().toISOString()}`);
    document.end();
  });

const buildDocumentBlueprints = (driver: DemoDriver): DemoDocumentBlueprint[] => {
  const driverSlug = slugify(driver.fullName);
  const hiredAt = driver.hiredAt?.toISOString().slice(0, 10) ?? '2024-01-15';

  return [
    {
      idSuffix: 'buletin',
      type: 'BULETIN',
      fileName: `ci-${driverSlug}.pdf`,
      issuedAt: '2024-05-10',
      expiresAt: '2034-05-09',
      notes: `Copie demo carte de identitate pentru ${driver.fullName}.`,
      title: `Carte identitate - ${driver.fullName}`,
    },
    {
      idSuffix: 'permis',
      type: 'PERMIS_FATA',
      fileName: `permis-${driverSlug}.pdf`,
      issuedAt: '2023-06-01',
      expiresAt: driver.licenseExpiry.toISOString().slice(0, 10),
      notes: `Permis demo incarcat pentru ${driver.fullName}.`,
      title: `Permis conducere - ${driver.fullName}`,
    },
    {
      idSuffix: 'atestat',
      type: 'ATESTAT',
      fileName: `atestat-${driverSlug}.pdf`,
      issuedAt: '2025-01-15',
      expiresAt: '2027-01-14',
      notes: `Atestat profesional demo pentru ${driver.fullName}.`,
      title: `Atestat profesional - ${driver.fullName}`,
    },
    {
      idSuffix: 'fisa-medicala',
      type: 'FISA_MEDICALA',
      fileName: `fisa-medicala-${driverSlug}.pdf`,
      issuedAt: '2026-01-20',
      expiresAt: '2027-01-19',
      notes: `Fisa medicala demo pentru ${driver.fullName}.`,
      title: `Fisa medicala - ${driver.fullName}`,
    },
    {
      idSuffix: 'contract',
      type: 'ATESTAT',
      fileName: `contract-${driverSlug}.pdf`,
      issuedAt: hiredAt,
      notes: `Anexa demo de contract operational pentru ${driver.fullName}.`,
      title: `Anexa contract - ${driver.fullName}`,
    },
  ];
};

const buildAvatarRecord = (driver: DemoDriver) => {
  const driverSlug = slugify(driver.fullName);
  const fileName = `avatar-demo-${driverSlug}.png`;
  const storageKey = `driver-avatars/${driver.id}/demo-avatar-${driverSlug}.png`;

  return {
    fileName,
    storageKey,
    body: demoAvatarPng,
    data: {
      fileName,
      mimeType: 'image/png',
      sizeBytes: demoAvatarPng.byteLength,
      storageKey,
      downloadUrl: `/api/drivers/${driver.id}/avatar/file`,
      uploadedAt: new Date().toISOString(),
    } satisfies Record<string, unknown>,
  };
};

const upsertDemoDocuments = async (driver: DemoDriver) => {
  const documentBlueprints = buildDocumentBlueprints(driver);

  for (const blueprint of documentBlueprints) {
    const documentId = `${driver.id}-${blueprint.idSuffix}`;
    const storageKey = `driver-documents/${driver.id}/${documentId}-${blueprint.fileName}`;
    const pdfBuffer = await toPdfBuffer(blueprint.title, [
      `Sofer: ${driver.fullName}`,
      `Telefon: ${driver.phone}`,
      `Permis: ${driver.licenseNumber}`,
      `Tip document: ${blueprint.type}`,
      blueprint.issuedAt ? `Data emitere: ${blueprint.issuedAt}` : 'Data emitere: nespecificata',
      blueprint.expiresAt ? `Data expirare: ${blueprint.expiresAt}` : 'Data expirare: fara termen',
      `Observatii: ${blueprint.notes}`,
    ]);

    await storageService.uploadFile({
      key: storageKey,
      body: pdfBuffer,
      contentType: 'application/pdf',
    });

    await prisma.driverDocument.upsert({
      where: { id: documentId },
      update: {
        driverId: driver.id,
        type: blueprint.type,
        fileKey: storageKey,
        fileName: blueprint.fileName,
        mimeType: 'application/pdf',
        sizeBytes: pdfBuffer.byteLength,
        status: DocumentStatus.APPROVED,
        reviewedBy: seedIds.adminUser,
        reviewedAt: new Date(),
        rejectionNote: null,
        issuedAt: blueprint.issuedAt ? new Date(blueprint.issuedAt) : null,
        expiresAt: blueprint.expiresAt ? new Date(blueprint.expiresAt) : null,
        notes: blueprint.notes,
        organizationId: driver.organizationId ?? seedIds.defaultOrganization,
      },
      create: {
        id: documentId,
        driverId: driver.id,
        type: blueprint.type,
        fileKey: storageKey,
        fileName: blueprint.fileName,
        mimeType: 'application/pdf',
        sizeBytes: pdfBuffer.byteLength,
        status: DocumentStatus.APPROVED,
        reviewedBy: seedIds.adminUser,
        reviewedAt: new Date(),
        issuedAt: blueprint.issuedAt ? new Date(blueprint.issuedAt) : null,
        expiresAt: blueprint.expiresAt ? new Date(blueprint.expiresAt) : null,
        notes: blueprint.notes,
        organizationId: driver.organizationId ?? seedIds.defaultOrganization,
      },
    });
  }
};

const loadDemoAssets = async () => {
  const drivers = await prisma.driver.findMany({
    where: {
      id: {
        in: demoDriverIds,
      },
    },
    select: {
      id: true,
      fullName: true,
      phone: true,
      licenseNumber: true,
      licenseExpiry: true,
      hiredAt: true,
      organizationId: true,
    },
    orderBy: {
      fullName: 'asc',
    },
  });

  for (const driver of drivers satisfies DemoDriver[]) {
    const avatar = buildAvatarRecord(driver);

    await storageService.uploadFile({
      key: avatar.storageKey,
      body: avatar.body,
      contentType: 'image/png',
    });

    await prisma.driver.update({
      where: {
        id: driver.id,
      },
      data: {
        avatar: avatar.data as Prisma.InputJsonValue,
      },
    });

    await upsertDemoDocuments(driver);
  }

  const summary = await prisma.driver.findMany({
    where: {
      id: {
        in: demoDriverIds,
      },
    },
    select: {
      fullName: true,
      avatar: true,
      _count: {
        select: {
          documentFiles: true,
        },
      },
    },
    orderBy: {
      fullName: 'asc',
    },
  });

  console.table(
    summary.map((driver) => ({
      driver: driver.fullName,
      avatar: Array.isArray(driver.avatar) ? false : Boolean(driver.avatar),
      documents: driver._count.documentFiles,
    }))
  );
};

loadDemoAssets()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

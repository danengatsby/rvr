import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { AccessNotice, PremiumFeatureButton } from '@/components/shared/FeatureAccess';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { apiService } from '@/services/api';
import type { Vehicle, VehicleDocument, VehicleDocumentType } from '@/types/vehicle.types';
import { getPremiumFeatureLockedMessage } from '@/utils/accessCopy';
import { formatDate, formatDistance } from '@/utils/formatters';

type VehicleDetailProps = {
  vehicle?: Vehicle | null;
  documentType: VehicleDocumentType;
  onDocumentTypeChange: (documentType: VehicleDocumentType) => void;
};

const vehicleDocumentOptions = [
  { value: 'CARTE', label: 'Carte' },
  { value: 'TALON', label: 'Talon' },
  { value: 'ITP', label: 'ITP' },
  { value: 'RCA', label: 'RCA' },
  { value: 'REVIZIE', label: 'Revizie' },
  { value: 'FOTOGRAFII', label: 'Fotografii vehicul' },
  { value: 'ALTELE', label: 'Altele' },
] as const;

type VehicleDocumentPreview = {
  title: string;
  code: string;
  issuedAt?: string;
  expiresAt?: string;
  fields: Array<{ label: string; value: string }>;
};

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const shiftDate = (value: string | undefined, years = 0, months = 0) => {
  if (!value) {
    return undefined;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  date.setFullYear(date.getFullYear() + years);
  date.setMonth(date.getMonth() + months);

  return date.toISOString();
};

const getVehicleRegistrationDate = (vehicle: Vehicle) => vehicle.createdAt ?? `${vehicle.year}-03-15`;

const getLatestVehicleDocument = (vehicle: Vehicle, documentType: VehicleDocumentType) =>
  [...(vehicle.documents ?? [])]
    .filter((document) => document.type === documentType)
    .sort((left, right) => right.uploadedAt.localeCompare(left.uploadedAt))[0];

const formatOptionalDate = (value?: string) => (value ? formatDate(value) : 'Nespecificat');

const formatDocumentSize = (sizeBytes?: number) =>
  typeof sizeBytes === 'number' && Number.isFinite(sizeBytes) ? `${(sizeBytes / 1024).toFixed(1)} KB` : 'Necunoscut';

const writePopupHtml = (popup: Window, title: string, body: string, footer: string) => {
  popup.document.open();
  popup.document.write(`
    <!doctype html>
    <html lang="ro">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          body {
            margin: 0;
            font-family: Georgia, "Times New Roman", serif;
            background: #e5e7eb;
            color: #0f172a;
          }
          .sheet {
            width: min(920px, calc(100% - 48px));
            margin: 24px auto;
            padding: 32px;
            background: #fffdf2;
            border: 2px solid #d4af37;
            box-shadow: 0 24px 80px rgba(15, 23, 42, 0.18);
          }
          .sheet-actions {
            display: flex;
            justify-content: flex-end;
            gap: 12px;
            margin-bottom: 20px;
          }
          .sheet-actions button,
          .sheet-actions a {
            border: 0;
            border-radius: 999px;
            padding: 10px 16px;
            background: #0f172a;
            color: #f8fafc;
            font: inherit;
            font-weight: 700;
            cursor: pointer;
            text-decoration: none;
          }
          .sheet-header {
            display: flex;
            justify-content: space-between;
            gap: 16px;
            align-items: flex-start;
            padding-bottom: 18px;
            border-bottom: 1px solid rgba(15, 23, 42, 0.14);
          }
          .sheet-header h1 {
            margin: 0 0 8px;
            font-size: 1.7rem;
          }
          .sheet-meta {
            margin-top: 18px;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px 20px;
          }
          .doc-row {
            display: flex;
            justify-content: space-between;
            gap: 16px;
            padding: 14px 0;
            border-bottom: 1px dashed rgba(15, 23, 42, 0.16);
          }
          .doc-row span {
            color: #475569;
          }
          .doc-code {
            display: inline-flex;
            padding: 8px 12px;
            border-radius: 999px;
            background: #fde68a;
            font-weight: 700;
          }
          .doc-viewer {
            margin-top: 24px;
            min-height: 560px;
            border: 1px solid rgba(15, 23, 42, 0.16);
            border-radius: 20px;
            overflow: hidden;
            background: #f8fafc;
          }
          .doc-viewer iframe,
          .doc-viewer img {
            display: block;
            width: 100%;
            border: 0;
          }
          .doc-viewer iframe {
            min-height: 560px;
          }
          .doc-viewer img {
            height: auto;
            object-fit: contain;
            background: #ffffff;
          }
          .doc-loading,
          .doc-download {
            display: flex;
            min-height: 360px;
            align-items: center;
            justify-content: center;
            color: #475569;
            font-size: 1rem;
          }
          .doc-footer {
            margin-top: 18px;
            color: #475569;
            font-size: 0.92rem;
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          ${body}
          <div class="doc-footer">${footer}</div>
        </div>
      </body>
    </html>
  `);
  popup.document.close();
};

const buildStoredDocumentViewer = (fileUrl: string, fileName: string, mimeType?: string) => {
  if (mimeType?.startsWith('image/')) {
    return `<div class="doc-viewer"><img src="${fileUrl}" alt="${escapeHtml(fileName)}" /></div>`;
  }

  if (mimeType === 'application/pdf' || !mimeType) {
    return `<div class="doc-viewer"><iframe src="${fileUrl}" title="${escapeHtml(fileName)}"></iframe></div>`;
  }

  return `
    <div class="doc-viewer">
      <div class="doc-download">
        <a href="${fileUrl}" download="${escapeHtml(fileName)}">Descarcă documentul</a>
      </div>
    </div>
  `;
};

const buildVehicleDocumentPreview = (
  vehicle: Vehicle,
  documentType: VehicleDocumentType,
  savedDocument: VehicleDocument
): VehicleDocumentPreview => {
  switch (documentType) {
    case 'CARTE':
      return {
        title: 'Carte de identitate vehicul salvată',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? getVehicleRegistrationDate(vehicle),
        expiresAt: savedDocument.expiresAt,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'VIN', value: vehicle.vin },
          { label: 'Marcă / model', value: `${vehicle.brand} ${vehicle.model}` },
          { label: 'Categorie', value: vehicle.category },
          { label: 'Culoare', value: vehicle.color ?? 'Nespecificată' },
          { label: 'Încărcat la', value: formatOptionalDate(savedDocument.uploadedAt) },
        ],
      };
    case 'TALON':
      return {
        title: 'Talon salvat în record',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? getVehicleRegistrationDate(vehicle),
        expiresAt: savedDocument.expiresAt,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'Șofer activ', value: vehicle.assignedDriverName ?? 'Nealocat' },
          { label: 'Status flotă', value: vehicle.status },
          { label: 'An fabricație', value: String(vehicle.year) },
          { label: 'Kilometraj', value: formatDistance(vehicle.kmTotal) },
          { label: 'Încărcat la', value: formatOptionalDate(savedDocument.uploadedAt) },
        ],
      };
    case 'ITP':
      return {
        title: 'Inspecție tehnică periodică salvată',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? shiftDate(vehicle.itpExpiry, -1),
        expiresAt: savedDocument.expiresAt ?? vehicle.itpExpiry,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'Stație ITP', value: 'Stație ITP Iași Centru' },
          { label: 'Rezultat', value: 'Admis' },
          { label: 'Kilometraj', value: formatDistance(vehicle.kmTotal) },
          { label: 'Format', value: savedDocument.mimeType ?? 'application/pdf' },
          { label: 'Mărime', value: formatDocumentSize(savedDocument.sizeBytes) },
        ],
      };
    case 'RCA':
      return {
        title: 'Poliță RCA salvată',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? shiftDate(vehicle.rcaExpiry, -1),
        expiresAt: savedDocument.expiresAt ?? vehicle.rcaExpiry,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'Asigurator', value: 'Asigurări Iași Nord' },
          { label: 'Stare poliță', value: 'Activă' },
          { label: 'Șofer activ', value: vehicle.assignedDriverName ?? 'Nealocat' },
          { label: 'Format', value: savedDocument.mimeType ?? 'application/pdf' },
          { label: 'Încărcat la', value: formatOptionalDate(savedDocument.uploadedAt) },
        ],
      };
    case 'FOTOGRAFII':
      return {
        title: 'Fotografii vehicul salvate',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? savedDocument.uploadedAt,
        expiresAt: savedDocument.expiresAt,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'Format', value: savedDocument.mimeType ?? 'image/jpeg' },
          { label: 'Mărime', value: formatDocumentSize(savedDocument.sizeBytes) },
          { label: 'Șofer activ', value: vehicle.assignedDriverName ?? 'Nealocat' },
          { label: 'Observații', value: savedDocument.notes ?? 'Set foto operațional pentru vehicul.' },
        ],
      };
    case 'ALTELE':
      return {
        title: 'Document intern salvat',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? savedDocument.uploadedAt,
        expiresAt: savedDocument.expiresAt,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'Tip MIME', value: savedDocument.mimeType ?? 'application/pdf' },
          { label: 'Mărime', value: formatDocumentSize(savedDocument.sizeBytes) },
          { label: 'Observații', value: savedDocument.notes ?? 'Document arhivat în recordul vehiculului.' },
          { label: 'Încărcat la', value: formatOptionalDate(savedDocument.uploadedAt) },
        ],
      };
    case 'REVIZIE':
    default:
      return {
        title: 'Fișă revizie salvată',
        code: savedDocument.id,
        issuedAt: savedDocument.issuedAt ?? shiftDate(vehicle.revizieExpiry, 0, -6),
        expiresAt: savedDocument.expiresAt ?? vehicle.revizieExpiry,
        fields: [
          { label: 'Număr auto', value: vehicle.plateNumber },
          { label: 'Fișier', value: savedDocument.fileName },
          { label: 'Service', value: 'Service Flotă Iași' },
          { label: 'Vehicul', value: `${vehicle.brand} ${vehicle.model}` },
          { label: 'Status flotă', value: vehicle.status },
          { label: 'Kilometraj', value: formatDistance(vehicle.kmTotal) },
          { label: 'Observații', value: savedDocument.notes ?? 'Revizie salvată în recordul vehiculului.' },
        ],
      };
  }
};

export const VehicleDetail = ({ vehicle, documentType, onDocumentTypeChange }: VehicleDetailProps) => {
  const { hasPremiumReportsAccess } = useSessionAccess();
  const vehicleId = vehicle?.id ?? null;
  const vehicleLabel = vehicle?.plateNumber ?? 'vehicul';
  const [vehicleReportUrl, setVehicleReportUrl] = useState<string | null>(null);
  const [vehicleReportFileName, setVehicleReportFileName] = useState<string | null>(null);
  const [vehicleReportMessage, setVehicleReportMessage] = useState<string | null>(null);
  const vehicleReportPopupRef = useRef<Window | null>(null);
  const renderVehicleReportPopupStatus = (title: string, message: string) => {
    const popup = vehicleReportPopupRef.current;

    if (!popup || popup.closed) {
      return;
    }

    popup.document.open();
    popup.document.write(`
      <!doctype html>
      <html lang="ro">
        <head>
          <meta charset="utf-8" />
          <title>${title}</title>
          <style>
            body {
              margin: 0;
              min-height: 100vh;
              display: grid;
              place-items: center;
              background: #e2e8f0;
              color: #0f172a;
              font-family: Georgia, "Times New Roman", serif;
            }
            .sheet {
              width: min(560px, calc(100% - 48px));
              padding: 32px;
              border-radius: 24px;
              background: #fffdf2;
              box-shadow: 0 24px 80px rgba(15, 23, 42, 0.18);
              border: 2px solid #d4af37;
            }
            h1 {
              margin: 0 0 12px;
              font-size: 1.5rem;
            }
            p {
              margin: 0;
              color: #475569;
              line-height: 1.6;
            }
          </style>
        </head>
        <body>
          <div class="sheet">
            <h1>${title}</h1>
            <p>${message}</p>
          </div>
        </body>
      </html>
    `);
    popup.document.close();
  };
  const vehicleReportMutation = useMutation({
    mutationFn: async () => {
      if (!vehicleId) {
        throw new Error('Nu există un vehicul selectat pentru raport.');
      }

      return apiService.generateVehicleReportPdf(vehicleId);
    },
    onSuccess: (pdfBlob) => {
      const nextFileName = `raport-${vehicleLabel}-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.pdf`;
      const nextUrl = URL.createObjectURL(pdfBlob);

      setVehicleReportUrl((currentUrl) => {
        if (currentUrl) {
          URL.revokeObjectURL(currentUrl);
        }

        return nextUrl;
      });
      setVehicleReportFileName(nextFileName);
      setVehicleReportMessage(`Raportul PDF pentru ${vehicleLabel} a fost generat și deschis în popup.`);

      if (vehicleReportPopupRef.current && !vehicleReportPopupRef.current.closed) {
        vehicleReportPopupRef.current.location.replace(nextUrl);
        vehicleReportPopupRef.current.focus();
      }
    },
    onError: () => {
      renderVehicleReportPopupStatus(`Raport ${vehicleLabel}`, 'Raportul PDF al vehiculului nu a putut fi generat.');
    },
  });

  useEffect(
    () => () => {
      if (vehicleReportUrl) {
        URL.revokeObjectURL(vehicleReportUrl);
      }
    },
    [vehicleReportUrl]
  );

  useEffect(() => {
    setVehicleReportMessage(null);
    setVehicleReportUrl((currentUrl) => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }

      return null;
    });
    setVehicleReportFileName(null);
  }, [vehicleId]);

  if (!vehicle) {
    return <div className="empty-state">Selectează un vehicul pentru detalii complete.</div>;
  }

  const savedDocument = getLatestVehicleDocument(vehicle, documentType);
  const vehicleReportErrorMessage = vehicleReportMutation.isError
    ? 'Nu am putut genera raportul PDF al vehiculului selectat.'
    : null;

  const handleGenerateVehicleReport = () => {
    if (!hasPremiumReportsAccess) {
      setVehicleReportMessage(getPremiumFeatureLockedMessage('vehiclePdfReport'));
      return;
    }

    if (!vehicleId) {
      return;
    }

    vehicleReportPopupRef.current = window.open('', `vehicle-report-${vehicle.id}`, 'popup=yes,width=1080,height=820');

    if (!vehicleReportPopupRef.current) {
      setVehicleReportMessage('Browserul a blocat popup-ul raportului pentru vehicul. Permite popup-uri și încearcă din nou.');
      return;
    }

    renderVehicleReportPopupStatus(`Raport ${vehicle.plateNumber}`, 'Se generează raportul PDF al vehiculului selectat...');
    vehicleReportMutation.mutate();
  };

  const handleSaveVehicleReport = () => {
    if (!vehicleReportUrl || !vehicleReportFileName) {
      return;
    }

    const link = document.createElement('a');
    link.href = vehicleReportUrl;
    link.download = vehicleReportFileName;
    link.click();
    setVehicleReportMessage(`Raportul PDF ${vehicleReportFileName} a fost salvat local.`);
  };

  const handleShowDocument = async () => {
    if (!savedDocument) {
      window.alert(`Nu există încă un document de tip ${documentType} salvat în recordul pentru ${vehicle.plateNumber}.`);
      return;
    }

    const popup = window.open('', `vehicle-document-${vehicle.id}`, 'popup=yes,width=860,height=720');

    if (!popup) {
      window.alert('Browserul a blocat popup-ul documentului.');
      return;
    }

    const renderPreviewPopup = (notice?: string) => {
      const preview = buildVehicleDocumentPreview(vehicle, documentType, savedDocument);
      const fieldRows = preview.fields
        .map(
          (field) => `
            <div class="doc-row">
              <span>${escapeHtml(field.label)}</span>
              <strong>${escapeHtml(field.value)}</strong>
            </div>
          `
        )
        .join('');

      writePopupHtml(
        popup,
        `${escapeHtml(preview.title)} • ${escapeHtml(vehicle.plateNumber)}`,
        `
          <div class="sheet-actions">
            <button type="button" onclick="window.close()">Închide</button>
          </div>
          <div class="sheet-header">
            <div>
              <h1>${escapeHtml(preview.title)}</h1>
              <div>${escapeHtml(vehicle.brand)} ${escapeHtml(vehicle.model)} • ${escapeHtml(vehicle.plateNumber)}</div>
              ${notice ? `<div style="margin-top: 10px; color: #b45309;">${escapeHtml(notice)}</div>` : ''}
            </div>
            <div class="doc-code">${escapeHtml(preview.code)}</div>
          </div>
          <div class="sheet-meta">
            <div><strong>Emis la</strong><div>${escapeHtml(preview.issuedAt ? formatDate(preview.issuedAt) : 'Nespecificat')}</div></div>
            <div><strong>Expiră la</strong><div>${escapeHtml(preview.expiresAt ? formatDate(preview.expiresAt) : 'Fără expirare')}</div></div>
          </div>
          <div style="margin-top: 18px;">${fieldRows}</div>
        `,
        'Document deschis din recordul vehiculului selectat.'
      );
      popup.focus();
    };

    if (!savedDocument.storageKey && !savedDocument.downloadUrl) {
      renderPreviewPopup();
      return;
    }

    writePopupHtml(
      popup,
      `Document ${escapeHtml(savedDocument.fileName)}`,
      `
        <div class="sheet-actions">
          <button type="button" onclick="window.close()">Închide</button>
        </div>
        <div class="sheet-header">
          <div>
            <h1>${escapeHtml(savedDocument.fileName)}</h1>
            <div>${escapeHtml(vehicle.brand)} ${escapeHtml(vehicle.model)} • ${escapeHtml(vehicle.plateNumber)}</div>
          </div>
          <div class="doc-code">${escapeHtml(savedDocument.type)}</div>
        </div>
        <div class="doc-loading">Se încarcă documentul salvat...</div>
      `,
      'Document real salvat în recordul vehiculului selectat.'
    );

    try {
      const fileBlob = await apiService.downloadVehicleDocument(vehicle.id, savedDocument.id);
      const fileUrl = URL.createObjectURL(fileBlob);
      const resolvedMimeType = savedDocument.mimeType || fileBlob.type || 'application/octet-stream';

      writePopupHtml(
        popup,
        `${escapeHtml(savedDocument.fileName)} • ${escapeHtml(vehicle.plateNumber)}`,
        `
          <div class="sheet-actions">
            <button type="button" onclick="window.close()">Închide</button>
            <a href="${fileUrl}" download="${escapeHtml(savedDocument.fileName)}">Descarcă</a>
          </div>
          <div class="sheet-header">
            <div>
              <h1>${escapeHtml(savedDocument.fileName)}</h1>
              <div>${escapeHtml(vehicle.brand)} ${escapeHtml(vehicle.model)} • ${escapeHtml(vehicle.plateNumber)}</div>
            </div>
            <div class="doc-code">${escapeHtml(savedDocument.type)}</div>
          </div>
          <div class="sheet-meta">
            <div><strong>Încărcat la</strong><div>${escapeHtml(formatOptionalDate(savedDocument.uploadedAt))}</div></div>
            <div><strong>Mărime</strong><div>${escapeHtml(formatDocumentSize(savedDocument.sizeBytes))}</div></div>
          </div>
          ${buildStoredDocumentViewer(fileUrl, savedDocument.fileName, resolvedMimeType)}
        `,
        'Document real salvat în recordul vehiculului selectat.'
      );

      popup.addEventListener(
        'beforeunload',
        () => {
          URL.revokeObjectURL(fileUrl);
        },
        { once: true }
      );
      popup.focus();
      return;
    } catch (_error) {
      renderPreviewPopup('Fișierul real nu a putut fi încărcat, afișez fișa din record.');
    }
  };

  return (
    <Card
      title={`Detalii ${vehicle.plateNumber}`}
      description={`${vehicle.brand} ${vehicle.model}`}
      actions={
        <div className="panel-actions">
          <PremiumFeatureButton
            type="button"
            variant="secondary"
            onClick={handleGenerateVehicleReport}
            hasAccess={hasPremiumReportsAccess}
            isBusy={vehicleReportMutation.isPending}
            lockedLabel="Raport premium"
            idleLabel="Generează raport"
            busyLabel="Se generează PDF..."
          />
          <Button type="button" onClick={handleSaveVehicleReport} disabled={!vehicleReportUrl || !vehicleReportFileName}>
            Salvează
          </Button>
        </div>
      }
    >
      <div className="panel-grid-2">
        <div>
          <strong>Status</strong>
          <div className="muted">{vehicle.status}</div>
        </div>
        <div>
          <strong>Șofer activ</strong>
          <div className="muted">{vehicle.assignedDriverName ?? 'Nealocat'}</div>
        </div>
        <div>
          <strong>Kilometraj</strong>
          <div className="muted">{formatDistance(vehicle.kmTotal)}</div>
        </div>
        <div>
          <strong>Revizie</strong>
          <div className="muted">{vehicle.revizieExpiry ? formatDate(vehicle.revizieExpiry) : 'Neplanificată'}</div>
        </div>
      </div>
      <div className="document-actions">
        {!hasPremiumReportsAccess ? <AccessNotice message={getPremiumFeatureLockedMessage('vehiclePdfReport')} /> : null}
        {vehicleReportMessage ? <AccessNotice message={vehicleReportMessage} /> : null}
        {vehicleReportErrorMessage ? <AccessNotice tone="error" message={vehicleReportErrorMessage} /> : null}
        <div className="muted">Alege documentul pe care vrei să îl afișezi pentru vehiculul selectat.</div>
        <div className="muted">
          {savedDocument
            ? `Document găsit în record: ${savedDocument.fileName}`
            : `Nu există încă un document ${documentType} salvat în recordul acestui vehicul.`}
        </div>
        <div className="document-actions-row">
          <div className="field">
            <label htmlFor="vehicleDetailDocumentType">Tip document</label>
            <Select
              id="vehicleDetailDocumentType"
              value={documentType}
              onChange={(event) => onDocumentTypeChange(event.target.value as VehicleDocumentType)}
            >
              {vehicleDocumentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <Button type="button" variant="secondary" onClick={handleShowDocument}>
            Arată document
          </Button>
        </div>
      </div>
    </Card>
  );
};

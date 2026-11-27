import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Driver, DriverDocumentType } from '@/types/driver.types';
import { getErrorMessage } from '@/utils/errors';
import { formatDate } from '@/utils/formatters';

type DriverDocumentsUploadFormProps = {
  driver?: Driver | null;
  onUpdated?: (driver: Driver) => void;
};

type DriverDocumentFormState = {
  documentType: DriverDocumentType;
  issuedAt: string;
  expiresAt: string;
  notes: string;
};

const initialDocumentFormState: DriverDocumentFormState = {
  documentType: 'PERMIS_FATA',
  issuedAt: '',
  expiresAt: '',
  notes: '',
};

const documentTypeLabels: Record<DriverDocumentType, string> = {
  PERMIS_FATA: 'Permis față',
  PERMIS_VERSO: 'Permis verso',
  BULETIN: 'Buletin / CI',
  CAZIER: 'Cazier',
  CONTRACT: 'Contract',
  ATESTAT: 'Atestat',
  FISA_MEDICALA: 'Fișă medicală',
  ALTELE: 'Altele',
  IDENTITY_CARD: 'Carte de identitate',
  DRIVER_LICENSE: 'Permis de conducere',
  TAXI_AUTHORIZATION: 'Autorizație taxi',
  MEDICAL_CERTIFICATE: 'Adeverință medicală',
  CRIMINAL_RECORD: 'Cazier judiciar',
};

const openBlob = (blob: Blob) => {
  const blobUrl = URL.createObjectURL(blob);
  const popup = window.open(blobUrl, '_blank', 'noopener,noreferrer');

  if (!popup) {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = 'fisier-sofer';
    link.click();
  }

  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
};

const formatOptionalDate = (value?: string) => (value ? formatDate(value) : 'nedefinit');

export const DriverDocumentsUploadForm = ({ driver, onUpdated }: DriverDocumentsUploadFormProps) => {
  const queryClient = useQueryClient();
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarFileName, setAvatarFileName] = useState('');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentFileName, setDocumentFileName] = useState('');
  const [documentFormState, setDocumentFormState] = useState(initialDocumentFormState);
  const [avatarSuccessMessage, setAvatarSuccessMessage] = useState<string | null>(null);
  const [documentSuccessMessage, setDocumentSuccessMessage] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const syncDriverState = (updatedDriver: Driver) => {
    queryClient.setQueryData<Driver[]>(queryKeys.drivers.list(), (currentDrivers) =>
      currentDrivers?.map((currentDriver) => (currentDriver.id === updatedDriver.id ? updatedDriver : currentDriver)) ?? []
    );
    onUpdated?.(updatedDriver);
  };

  const avatarUploadMutation = useMutation({
    mutationFn: (payload: FormData) => apiService.uploadDriverAvatar(driver!.id, payload),
    onSuccess: (updatedDriver) => {
      syncDriverState(updatedDriver);
      setAvatarFile(null);
      setAvatarFileName('');
      setAvatarSuccessMessage(`Avatarul a fost salvat în recordul șoferului ${updatedDriver.fullName}.`);
    },
  });

  const documentUploadMutation = useMutation({
    mutationFn: (payload: FormData) => apiService.uploadDriverDocument(driver!.id, payload),
    onSuccess: (updatedDriver) => {
      syncDriverState(updatedDriver);
      setDocumentFile(null);
      setDocumentFileName('');
      setDocumentFormState(initialDocumentFormState);
      setDocumentSuccessMessage(`Documentul a fost salvat în recordul șoferului ${updatedDriver.fullName}.`);
    },
  });

  useEffect(() => {
    setAvatarFile(null);
    setAvatarFileName('');
    setDocumentFile(null);
    setDocumentFileName('');
    setDocumentFormState(initialDocumentFormState);
    setAvatarSuccessMessage(null);
    setDocumentSuccessMessage(null);
    setDownloadError(null);
  }, [driver?.id]);

  if (!driver) {
    return <div className="empty-state">Selectează un șofer pentru a încărca avatarul și documentele lui.</div>;
  }

  const handleAvatarFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setAvatarFile(file);
    setAvatarFileName(file?.name ?? '');
    setAvatarSuccessMessage(null);
  };

  const handleDocumentFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setDocumentFile(file);
    setDocumentFileName(file?.name ?? '');
    setDocumentSuccessMessage(null);
  };

  const handleAvatarSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!avatarFile) {
      return;
    }

    const payload = new FormData();
    payload.append('file', avatarFile);
    avatarUploadMutation.mutate(payload);
  };

  const handleDocumentSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!documentFile) {
      return;
    }

    const payload = new FormData();
    payload.append('file', documentFile);
    payload.append('documentType', documentFormState.documentType);

    if (documentFormState.issuedAt) {
      payload.append('issuedAt', documentFormState.issuedAt);
    }

    if (documentFormState.expiresAt) {
      payload.append('expiresAt', documentFormState.expiresAt);
    }

    if (documentFormState.notes.trim()) {
      payload.append('notes', documentFormState.notes.trim());
    }

    documentUploadMutation.mutate(payload);
  };

  const handleAvatarDownload = async () => {
    if (!driver.avatar) {
      return;
    }

    try {
      setDownloadError(null);
      openBlob(await apiService.downloadDriverAvatar(driver.id));
    } catch (error) {
      setDownloadError(getErrorMessage(error, 'Nu am putut deschide avatarul șoferului.'));
    }
  };

  const handleDocumentDownload = async (documentId: string) => {
    try {
      setDownloadError(null);
      openBlob(await apiService.downloadDriverDocument(driver.id, documentId));
    } catch (error) {
      setDownloadError(getErrorMessage(error, 'Nu am putut deschide documentul șoferului.'));
    }
  };

  const avatarErrorMessage = avatarUploadMutation.isError
    ? getErrorMessage(avatarUploadMutation.error, 'Nu am putut salva avatarul șoferului.')
    : null;
  const documentErrorMessage = documentUploadMutation.isError
    ? getErrorMessage(documentUploadMutation.error, 'Nu am putut salva documentul șoferului.')
    : null;

  return (
    <div className="stack">
      <div className="hero-kpi">
        <strong>Record șofer</strong>
        <div className="muted">
          {driver.fullName} • {driver.phone} • {driver.currentVehiclePlate ?? 'fără vehicul alocat'}
        </div>
        <div className="muted">
          Avatar: {driver.avatar?.fileName ?? 'neîncărcat'} • Documente salvate: {driver.documents?.length ?? 0}
        </div>
      </div>

      <form className="form-grid" onSubmit={handleAvatarSubmit}>
        <div className="field form-grid-full">
          <label htmlFor="driverAvatarFile">Avatar șofer</label>
          <Input
            id="driverAvatarFile"
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            onChange={handleAvatarFileChange}
            required
            disabled={avatarUploadMutation.isPending}
          />
          <span className="muted">
            {avatarFileName ? `Fișier selectat: ${avatarFileName}` : 'Acceptă JPG, PNG sau WEBP pentru avatar.'}
          </span>
        </div>
        <div className="form-grid-full">
          <Button type="submit" disabled={!avatarFile || avatarUploadMutation.isPending}>
            {avatarUploadMutation.isPending ? 'Se salvează avatarul...' : 'Salvează avatarul șoferului'}
          </Button>
        </div>
      </form>

      {avatarSuccessMessage ? <div className="muted">{avatarSuccessMessage}</div> : null}
      {avatarErrorMessage ? <div className="field-error">{avatarErrorMessage}</div> : null}

      <form className="form-grid" onSubmit={handleDocumentSubmit}>
        <div className="field">
          <label htmlFor="driverDocumentType">Tip document</label>
          <Select
            id="driverDocumentType"
            value={documentFormState.documentType}
            onChange={(event) =>
              setDocumentFormState((currentState) => ({
                ...currentState,
                documentType: event.target.value as DriverDocumentType,
              }))
            }
          >
            {Object.entries(documentTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <div className="field">
          <label htmlFor="driverDocumentFile">Imagine document</label>
          <Input
            id="driverDocumentFile"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={handleDocumentFileChange}
            required
            disabled={documentUploadMutation.isPending}
          />
          <span className="muted">
            {documentFileName ? `Fișier selectat: ${documentFileName}` : 'Acceptă PDF, JPG, PNG sau WEBP.'}
          </span>
        </div>

        <div className="field">
          <label htmlFor="driverDocumentIssuedAt">Data documentului</label>
          <Input
            id="driverDocumentIssuedAt"
            type="date"
            value={documentFormState.issuedAt}
            onChange={(event) => setDocumentFormState((currentState) => ({ ...currentState, issuedAt: event.target.value }))}
            disabled={documentUploadMutation.isPending}
          />
        </div>

        <div className="field">
          <label htmlFor="driverDocumentExpiresAt">Expirare document</label>
          <Input
            id="driverDocumentExpiresAt"
            type="date"
            value={documentFormState.expiresAt}
            onChange={(event) => setDocumentFormState((currentState) => ({ ...currentState, expiresAt: event.target.value }))}
            disabled={documentUploadMutation.isPending}
          />
        </div>

        <div className="field form-grid-full">
          <label htmlFor="driverDocumentNotes">Observații</label>
          <Textarea
            id="driverDocumentNotes"
            placeholder="Serie document, emitent, observații interne..."
            value={documentFormState.notes}
            onChange={(event) => setDocumentFormState((currentState) => ({ ...currentState, notes: event.target.value }))}
            disabled={documentUploadMutation.isPending}
          />
        </div>

        <div className="form-grid-full">
          <Button type="submit" disabled={!documentFile || documentUploadMutation.isPending}>
            {documentUploadMutation.isPending ? 'Se salvează documentul...' : 'Adaugă document în recordul șoferului'}
          </Button>
        </div>
      </form>

      {documentSuccessMessage ? <div className="muted">{documentSuccessMessage}</div> : null}
      {documentErrorMessage ? <div className="field-error">{documentErrorMessage}</div> : null}

      <div className="document-actions">
        <strong>Imagini și documente salvate</strong>
        {driver.avatar ? (
          <div className="document-actions-row">
            <div>
              <strong>Avatar</strong>
              <div className="muted">
                {driver.avatar.fileName} • încărcat la {formatOptionalDate(driver.avatar.uploadedAt)}
              </div>
            </div>
            <Button type="button" variant="ghost" onClick={handleAvatarDownload}>
              Deschide
            </Button>
          </div>
        ) : (
          <div className="muted">Avatarul șoferului nu este încă încărcat.</div>
        )}

        {(driver.documents ?? []).length ? (
          driver.documents!.map((document) => (
            <div key={document.id} className="document-actions-row">
              <div>
                <strong>{documentTypeLabels[document.type]}</strong>
                <div className="muted">
                  {document.fileName} • emis {formatOptionalDate(document.issuedAt)} • expiră {formatOptionalDate(document.expiresAt)}
                </div>
                <div className="muted">Încărcat la {formatOptionalDate(document.uploadedAt)}</div>
              </div>
              <Button type="button" variant="ghost" onClick={() => handleDocumentDownload(document.id)}>
                Deschide
              </Button>
            </div>
          ))
        ) : (
          <div className="muted">Nu există documente încărcate în recordul șoferului.</div>
        )}
        {downloadError ? <div className="field-error">{downloadError}</div> : null}
      </div>
    </div>
  );
};

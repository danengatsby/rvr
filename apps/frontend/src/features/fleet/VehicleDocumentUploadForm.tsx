import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { apiService } from '@/services/api';
import type { Vehicle, VehicleDocumentType } from '@/types/vehicle.types';
import { getErrorMessage } from '@/utils/errors';
import { syncVehicleInListCache } from './vehicleQueryUtils';

type VehicleDocumentUploadFormProps = {
  vehicle?: Vehicle | null;
  onUploaded?: (vehicle: Vehicle, documentType: VehicleDocumentType) => void;
};

type VehicleDocumentFormState = {
  documentType: VehicleDocumentType;
  issuedAt: string;
  expiresAt: string;
  notes: string;
};

const initialFormState: VehicleDocumentFormState = {
  documentType: 'CARTE',
  issuedAt: '',
  expiresAt: '',
  notes: '',
};

export const VehicleDocumentUploadForm = ({ vehicle, onUploaded }: VehicleDocumentUploadFormProps) => {
  const queryClient = useQueryClient();
  const [formState, setFormState] = useState(initialFormState);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const uploadDocumentMutation = useMutation({
    mutationFn: (payload: FormData) => apiService.uploadVehicleDocument(vehicle!.id, payload),
    onSuccess: (updatedVehicle, payload) => {
      const uploadedDocumentType = payload.get('documentType');
      syncVehicleInListCache(queryClient, updatedVehicle);
      onUploaded?.(
        updatedVehicle,
        typeof uploadedDocumentType === 'string' ? (uploadedDocumentType as VehicleDocumentType) : formState.documentType
      );
      setFormState(initialFormState);
      setSelectedFileName('');
      setSelectedFile(null);
      setSuccessMessage(`Documentul a fost adăugat în recordul vehiculului ${updatedVehicle.plateNumber}.`);
    },
  });

  useEffect(() => {
    setFormState(initialFormState);
    setSelectedFileName('');
    setSelectedFile(null);
    setSuccessMessage(null);
  }, [vehicle?.id]);

  if (!vehicle) {
    return <div className="empty-state">Selectează un vehicul pentru a încărca documentele lui.</div>;
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setSelectedFileName(file?.name ?? '');
    setSuccessMessage(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile) {
      return;
    }

    const payload = new FormData();
    payload.append('file', selectedFile);
    payload.append('documentType', formState.documentType);

    if (formState.issuedAt) {
      payload.append('issuedAt', formState.issuedAt);
    }

    if (formState.expiresAt) {
      payload.append('expiresAt', formState.expiresAt);
    }

    if (formState.notes.trim()) {
      payload.append('notes', formState.notes.trim());
    }

    uploadDocumentMutation.mutate(payload);
  };

  const errorMessage = uploadDocumentMutation.isError
    ? getErrorMessage(uploadDocumentMutation.error, 'Nu am putut adăuga documentul la vehicul.')
    : null;

  return (
    <form className="form-grid" onSubmit={handleSubmit}>
      <div className="form-grid-full">
        <div className="hero-kpi">
          <strong>Vehicul selectat</strong>
          <div className="muted">
            {vehicle.plateNumber} • {vehicle.brand} {vehicle.model} • {vehicle.assignedDriverName ?? 'fără șofer alocat'}
          </div>
          <div className="muted">Documente salvate în record: {vehicle.documents?.length ?? 0}</div>
        </div>
      </div>

      <div className="field">
        <label htmlFor="vehicleDocumentType">Tip document</label>
        <Select
          id="vehicleDocumentType"
          value={formState.documentType}
          onChange={(event) =>
            setFormState((currentState) => ({
              ...currentState,
              documentType: event.target.value as VehicleDocumentType,
            }))
          }
        >
          <option value="CARTE">Carte</option>
          <option value="TALON">Talon</option>
          <option value="ITP">ITP</option>
          <option value="RCA">RCA</option>
          <option value="REVIZIE">Revizie</option>
          <option value="FOTOGRAFII">Fotografii vehicul</option>
          <option value="ALTELE">Altele</option>
        </Select>
      </div>

      <div className="field">
        <label htmlFor="vehicleDocumentFile">Fișier document</label>
        <Input
          id="vehicleDocumentFile"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          onChange={handleFileChange}
          required
          disabled={uploadDocumentMutation.isPending}
        />
        <span className="muted">
          {selectedFileName ? `Fișier selectat: ${selectedFileName}` : 'Acceptă PDF, JPG, PNG sau WEBP.'}
        </span>
      </div>

      <div className="field">
        <label htmlFor="vehicleDocumentIssuedAt">Data documentului</label>
        <Input
          id="vehicleDocumentIssuedAt"
          type="date"
          value={formState.issuedAt}
          onChange={(event) => setFormState((currentState) => ({ ...currentState, issuedAt: event.target.value }))}
          disabled={uploadDocumentMutation.isPending}
        />
      </div>

      <div className="field">
        <label htmlFor="vehicleDocumentExpiresAt">Expirare document</label>
        <Input
          id="vehicleDocumentExpiresAt"
          type="date"
          value={formState.expiresAt}
          onChange={(event) => setFormState((currentState) => ({ ...currentState, expiresAt: event.target.value }))}
          disabled={uploadDocumentMutation.isPending}
        />
      </div>

      <div className="field form-grid-full">
        <label htmlFor="vehicleDocumentNotes">Observații</label>
        <Textarea
          id="vehicleDocumentNotes"
          placeholder="Note interne, furnizor, serie document, expirare condiționată..."
          value={formState.notes}
          onChange={(event) => setFormState((currentState) => ({ ...currentState, notes: event.target.value }))}
          disabled={uploadDocumentMutation.isPending}
        />
      </div>

      <div className="form-grid-full">
        <Button type="submit" disabled={!selectedFile || uploadDocumentMutation.isPending}>
          {uploadDocumentMutation.isPending
            ? `Se salvează în recordul ${vehicle.plateNumber}...`
            : `Încarcă document pentru ${vehicle.plateNumber}`}
        </Button>
      </div>
      {successMessage ? <div className="form-grid-full muted">{successMessage}</div> : null}
      {errorMessage ? <div className="form-grid-full field-error">{errorMessage}</div> : null}
    </form>
  );
};

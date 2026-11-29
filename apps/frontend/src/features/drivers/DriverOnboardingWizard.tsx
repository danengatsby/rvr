import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  driverOnboardingCreateSchema,
  type Driver,
  type DriverDocument,
  type DriverOnboardingCreateInput,
  type DriverOnboardingDraftRequest,
  type DriverOnboardingStatusResponse,
} from '@taxi/shared';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Vehicle } from '@/types/vehicle.types';
import { getErrorMessage } from '@/utils/errors';
import { labelFor, vehicleCategoryLabel } from '@/utils/labels';
import {
  DRIVER_ONBOARDING_STEPS,
  DRIVER_OPTIONAL_DOCUMENT_OPTIONS,
  DRIVER_REQUIRED_DOCUMENT_OPTIONS,
  type OnboardingDocumentType,
} from './driverOnboarding.constants';

type DriverOnboardingWizardProps = {
  onClose: () => void;
  resumeDriverId?: string | null;
};

type PersonalDataFormValues = DriverOnboardingCreateInput;

type DocumentDraft = {
  file: File | null;
  issuedAt: string;
  expiresAt: string;
  notes: string;
};

const createInitialDocumentDrafts = () =>
  Object.fromEntries(
    [...DRIVER_REQUIRED_DOCUMENT_OPTIONS, ...DRIVER_OPTIONAL_DOCUMENT_OPTIONS].map(({ type }) => [
      type,
      {
        file: null,
        issuedAt: '',
        expiresAt: '',
        notes: '',
      } satisfies DocumentDraft,
    ])
  ) as Record<OnboardingDocumentType, DocumentDraft>;

const getPersonalDataDefaults = (): PersonalDataFormValues => ({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  cnp: '',
  address: '',
  licenseNumber: '',
  licenseCategory: '',
  licenseExpiry: '',
  hiredAt: '',
});

const mapDriverToPersonalDataDefaults = (driver?: Driver | null): PersonalDataFormValues => ({
  firstName: driver?.firstName ?? '',
  lastName: driver?.lastName ?? '',
  email: driver?.email ?? '',
  phone: driver?.phone ?? '',
  cnp: '',
  address: driver?.address ?? '',
  licenseNumber: driver?.licenseNumber ?? '',
  licenseCategory: driver?.licenseCategory ?? '',
  licenseExpiry: driver?.licenseExpiry ?? '',
  hiredAt: driver?.hiredAt ?? '',
});

const normalizePersonalDataPayload = (values: PersonalDataFormValues): DriverOnboardingCreateInput => ({
  ...values,
  hiredAt: values.hiredAt?.trim() ? values.hiredAt.trim() : undefined,
});

const normalizeUploadedDocuments = (documents: DriverDocument[], nextDocument: DriverDocument) => [
  ...documents.filter((document) => document.type !== nextDocument.type),
  nextDocument,
].sort((leftDocument, rightDocument) => leftDocument.type.localeCompare(rightDocument.type));

const DocumentsStep = ({
  documents,
  drafts,
  onDraftChange,
  onUpload,
  onContinue,
  uploadPendingFor,
  uploadError,
}: {
  documents: DriverDocument[];
  drafts: Record<OnboardingDocumentType, DocumentDraft>;
  onDraftChange: (type: OnboardingDocumentType, patch: Partial<DocumentDraft>) => void;
  onUpload: (type: OnboardingDocumentType) => void;
  onContinue: () => void;
  uploadPendingFor?: OnboardingDocumentType;
  uploadError: string | null;
}) => {
  const requiredDocumentsComplete = DRIVER_REQUIRED_DOCUMENT_OPTIONS.every(({ type }) =>
    documents.some((document) => document.type === type && document.status !== 'REJECTED')
  );

  const renderDocumentCard = (
    type: OnboardingDocumentType,
    label: string,
    isRequired: boolean
  ) => {
    const uploadedDocument = documents.find((document) => document.type === type);
    const isUploading = uploadPendingFor === type;

    return (
      <article key={type} className="driver-onboarding-doc-card">
        <div className="driver-onboarding-doc-head">
          <div>
            <strong>{label}</strong>
            <div className="muted">{isRequired ? 'Obligatoriu pentru continuare' : 'Opțional în dosarul inițial'}</div>
          </div>
          {uploadedDocument ? (
            <span className={`status-chip status-chip-${String(uploadedDocument.status ?? 'pending').toLowerCase()}`}>
              {uploadedDocument.status ?? 'PENDING'}
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor={`driver-onboarding-file-${type}`}>Fișier</label>
          <Input
            id={`driver-onboarding-file-${type}`}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={(event) =>
              onDraftChange(type, {
                file: event.target.files?.[0] ?? null,
              })
            }
            disabled={isUploading}
          />
          <span className="muted">
            {drafts[type].file?.name ?? uploadedDocument?.fileName ?? 'Acceptă PDF, JPG, PNG sau WEBP.'}
          </span>
        </div>

        <div className="driver-onboarding-doc-grid">
          <div className="field">
            <label htmlFor={`driver-onboarding-issued-${type}`}>Data emiterii</label>
            <Input
              id={`driver-onboarding-issued-${type}`}
              type="date"
              value={drafts[type].issuedAt}
              onChange={(event) => onDraftChange(type, { issuedAt: event.target.value })}
              disabled={isUploading}
            />
          </div>
          <div className="field">
            <label htmlFor={`driver-onboarding-expires-${type}`}>Expirare</label>
            <Input
              id={`driver-onboarding-expires-${type}`}
              type="date"
              value={drafts[type].expiresAt}
              onChange={(event) => onDraftChange(type, { expiresAt: event.target.value })}
              disabled={isUploading}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor={`driver-onboarding-notes-${type}`}>Observații</label>
          <Textarea
            id={`driver-onboarding-notes-${type}`}
            placeholder="Serie document, emitent, observații interne..."
            value={drafts[type].notes}
            onChange={(event) => onDraftChange(type, { notes: event.target.value })}
            disabled={isUploading}
          />
        </div>

        <div className="panel-actions">
          <Button type="button" variant="secondary" onClick={() => onUpload(type)} disabled={!drafts[type].file || isUploading}>
            {isUploading ? 'Se încarcă...' : uploadedDocument ? 'Înlocuiește documentul' : 'Încarcă documentul'}
          </Button>
        </div>
      </article>
    );
  };

  return (
    <div className="stack">
      <div className="hero-kpi">
        <strong>Documente obligatorii</strong>
        <div className="muted">
          Încarcă cele 4 documente necesare pentru a putea trece la atribuirea vehiculului.
        </div>
      </div>

      <div className="driver-onboarding-docs">
        {DRIVER_REQUIRED_DOCUMENT_OPTIONS.map(({ type, label }) => renderDocumentCard(type, label, true))}
      </div>

      <div className="hero-kpi">
        <strong>Documente opționale</strong>
        <div className="muted">Poți adăuga și cazierul sau contractul semnat direct în dosarul inițial.</div>
      </div>

      <div className="driver-onboarding-docs">
        {DRIVER_OPTIONAL_DOCUMENT_OPTIONS.map(({ type, label }) => renderDocumentCard(type, label, false))}
      </div>

      {uploadError ? <div className="field-error">{uploadError}</div> : null}

      <div className="panel-actions">
        <Button type="button" onClick={onContinue} disabled={!requiredDocumentsComplete}>
          Continuă la vehicul
        </Button>
      </div>
    </div>
  );
};

const PersonalDataStep = ({
  onSubmit,
  isPending,
  errorMessage,
  defaultValues,
  submitLabel,
}: {
  onSubmit: (values: PersonalDataFormValues) => Promise<void>;
  isPending: boolean;
  errorMessage: string | null;
  defaultValues: PersonalDataFormValues;
  submitLabel: string;
}) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PersonalDataFormValues>({
    resolver: zodResolver(driverOnboardingCreateSchema),
    defaultValues,
  });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  return (
    <form className="form-grid" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="driverOnboardingFirstName">Prenume</label>
        <Input id="driverOnboardingFirstName" {...register('firstName')} disabled={isPending} />
        {errors.firstName ? <span className="field-error">{errors.firstName.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingLastName">Nume</label>
        <Input id="driverOnboardingLastName" {...register('lastName')} disabled={isPending} />
        {errors.lastName ? <span className="field-error">{errors.lastName.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingEmail">Email</label>
        <Input id="driverOnboardingEmail" type="email" {...register('email')} disabled={isPending} />
        {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingPhone">Telefon</label>
        <Input id="driverOnboardingPhone" {...register('phone')} disabled={isPending} />
        {errors.phone ? <span className="field-error">{errors.phone.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingCnp">CNP</label>
        <Input id="driverOnboardingCnp" {...register('cnp')} disabled={isPending} />
        {errors.cnp ? <span className="field-error">{errors.cnp.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingLicenseNumber">Număr permis</label>
        <Input id="driverOnboardingLicenseNumber" {...register('licenseNumber')} disabled={isPending} />
        {errors.licenseNumber ? <span className="field-error">{errors.licenseNumber.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingLicenseCategory">Categorie permis</label>
        <Input id="driverOnboardingLicenseCategory" {...register('licenseCategory')} disabled={isPending} />
        {errors.licenseCategory ? <span className="field-error">{errors.licenseCategory.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingLicenseExpiry">Expirare permis</label>
        <Input id="driverOnboardingLicenseExpiry" type="date" {...register('licenseExpiry')} disabled={isPending} />
        {errors.licenseExpiry ? <span className="field-error">{errors.licenseExpiry.message}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="driverOnboardingHiredAt">Data angajării</label>
        <Input id="driverOnboardingHiredAt" type="date" {...register('hiredAt')} disabled={isPending} />
      </div>
      <div className="field form-grid-full">
        <label htmlFor="driverOnboardingAddress">Adresă</label>
        <Textarea id="driverOnboardingAddress" {...register('address')} disabled={isPending} />
        {errors.address ? <span className="field-error">{errors.address.message}</span> : null}
      </div>
      <div className="form-grid-full panel-actions">
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Se salvează...' : submitLabel}
        </Button>
      </div>
      {errorMessage ? <div className="form-grid-full field-error">{errorMessage}</div> : null}
    </form>
  );
};

const VehicleStep = ({
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  onAssign,
  isPending,
  isLoading,
  errorMessage,
}: {
  vehicles: Vehicle[];
  selectedVehicleId: string;
  onSelectVehicle: (vehicleId: string) => void;
  onAssign: () => void;
  isPending: boolean;
  isLoading: boolean;
  errorMessage: string | null;
}) => (
  <div className="stack">
    <div className="hero-kpi">
      <strong>Vehicule disponibile</strong>
      <div className="muted">Alege un vehicul activ și nealocat pentru a trimite dosarul la revizie finală.</div>
    </div>

    {isLoading ? (
      <div className="empty-state">Se încarcă vehiculele disponibile...</div>
    ) : vehicles.length ? (
      <div className="driver-vehicle-list">
        {vehicles.map((vehicle) => (
          <button
            key={vehicle.id}
            type="button"
            className={`driver-vehicle-option ${selectedVehicleId === vehicle.id ? 'driver-vehicle-option-active' : ''}`.trim()}
            onClick={() => onSelectVehicle(vehicle.id)}
          >
            <strong>{vehicle.plateNumber}</strong>
            <span className="muted">
              {vehicle.brand} {vehicle.model} • {vehicle.category ? labelFor(vehicleCategoryLabel, vehicle.category) : 'fără categorie'} • {vehicle.year}
            </span>
          </button>
        ))}
      </div>
    ) : (
      <div className="empty-state">Nu există vehicule active și nealocate în flotă.</div>
    )}

    <div className="panel-actions">
      <Button type="button" onClick={onAssign} disabled={!selectedVehicleId || isPending || isLoading || !vehicles.length}>
        {isPending ? 'Se alocă vehiculul...' : 'Trimite la revizie admin'}
      </Button>
    </div>
    {errorMessage ? <div className="field-error">{errorMessage}</div> : null}
  </div>
);

export const DriverOnboardingWizard = ({ onClose, resumeDriverId }: DriverOnboardingWizardProps) => {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [driverName, setDriverName] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [uploadedDocuments, setUploadedDocuments] = useState<DriverDocument[]>([]);
  const [documentDrafts, setDocumentDrafts] = useState(createInitialDocumentDrafts);
  const [onboardingStatusSnapshot, setOnboardingStatusSnapshot] = useState<DriverOnboardingStatusResponse | null>(null);

  const onboardingStatusQuery = useQuery({
    queryKey: resumeDriverId ? queryKeys.drivers.onboardingStatus(resumeDriverId) : queryKeys.drivers.all,
    queryFn: () => apiService.getDriverOnboardingStatus(resumeDriverId!),
    enabled: Boolean(resumeDriverId),
  });

  useEffect(() => {
    if (!resumeDriverId) {
      setStep(1);
      setDriverId(null);
      setDriverName('');
      setSelectedVehicleId('');
      setUploadedDocuments([]);
      setDocumentDrafts(createInitialDocumentDrafts());
      setOnboardingStatusSnapshot(null);
      return;
    }

    if (!onboardingStatusQuery.data) {
      return;
    }

    setOnboardingStatusSnapshot(onboardingStatusQuery.data);
    setDriverId(onboardingStatusQuery.data.driver.id);
    setDriverName(onboardingStatusQuery.data.driver.fullName);
    setSelectedVehicleId(onboardingStatusQuery.data.driver.currentVehicleId ?? '');
    setUploadedDocuments(onboardingStatusQuery.data.driver.documents ?? []);
    setDocumentDrafts(createInitialDocumentDrafts());
    setStep(onboardingStatusQuery.data.resumeStep);
  }, [onboardingStatusQuery.data, resumeDriverId]);

  const createDriverMutation = useMutation({
    mutationFn: async (values: PersonalDataFormValues) => apiService.createDriverOnboarding(normalizePersonalDataPayload(values)),
    onSuccess: (driver) => {
      setDriverId(driver.id);
      setDriverName(driver.fullName);
      setOnboardingStatusSnapshot((currentStatus) =>
        currentStatus
          ? {
              ...currentStatus,
              driver,
              currentStep: 2,
              resumeStep: 2,
            }
          : null
      );
      setStep(2);
      void queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() });
    },
  });

  const updateOnboardingMutation = useMutation({
    mutationFn: async ({
      driverId: targetDriverId,
      payload,
    }: {
      driverId: string;
      payload: DriverOnboardingDraftRequest;
    }) => apiService.updateDriverOnboarding(targetDriverId, payload),
    onSuccess: (driver) => {
      setDriverName(driver.fullName);
      setOnboardingStatusSnapshot((currentStatus) =>
        currentStatus
          ? {
              ...currentStatus,
              driver,
            }
          : currentStatus
      );
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
      ]);
    },
  });

  const uploadDocumentMutation = useMutation({
    mutationFn: async ({ type, draft }: { type: OnboardingDocumentType; draft: DocumentDraft }) => {
      if (!driverId) {
        throw new Error('ID-ul șoferului lipsește pentru încărcarea documentului.');
      }

      if (!draft.file) {
        throw new Error('Selectează un fișier înainte de încărcare.');
      }

      const payload = new FormData();
      payload.append('file', draft.file);
      payload.append('type', type);

      if (draft.issuedAt) {
        payload.append('issuedAt', draft.issuedAt);
      }

      if (draft.expiresAt) {
        payload.append('expiresAt', draft.expiresAt);
      }

      if (draft.notes.trim()) {
        payload.append('notes', draft.notes.trim());
      }

      return apiService.uploadDriverOnboardingDocument(driverId, payload);
    },
    onSuccess: (document, variables) => {
      setUploadedDocuments((currentDocuments) => normalizeUploadedDocuments(currentDocuments, document));
      setDocumentDrafts((currentDrafts) => ({
        ...currentDrafts,
        [variables.type]: {
          file: null,
          issuedAt: '',
          expiresAt: '',
          notes: '',
        },
      }));
      void queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() });
    },
  });

  const advanceToVehicleMutation = useMutation({
    mutationFn: async () => {
      if (!driverId) {
        throw new Error('ID-ul șoferului lipsește pentru avansarea dosarului.');
      }

      return apiService.updateDriverOnboarding(driverId, { onboardingStep: 3 });
    },
    onSuccess: (driver) => {
      setOnboardingStatusSnapshot((currentStatus) =>
        currentStatus
          ? {
              ...currentStatus,
              driver,
              currentStep: 3,
              resumeStep: 3,
              documentsComplete: true,
            }
          : currentStatus
      );
      setStep(3);
      void queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() });
    },
  });

  const reopenRejectedDossierMutation = useMutation({
    mutationFn: async () => {
      if (!driverId) {
        throw new Error('ID-ul șoferului lipsește pentru reluarea dosarului.');
      }

      return apiService.updateDriverOnboarding(driverId, { onboardingStep: 2 });
    },
    onSuccess: (driver) => {
      setOnboardingStatusSnapshot((currentStatus) =>
        currentStatus
          ? {
              ...currentStatus,
              driver,
              currentStep: 2,
              resumeStep: 2,
            }
          : currentStatus
      );
      setStep(2);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
      ]);
    },
  });

  const vehiclesQuery = useQuery({
    queryKey: queryKeys.vehicles.onboardingAvailable(),
    queryFn: () => apiService.getVehicles({ page: 1, pageSize: 200 }),
    enabled: step === 3,
  });

  const availableVehicles = useMemo(
    () =>
      (vehiclesQuery.data ?? [])
        .filter(
          (vehicle) => vehicle.status === 'ACTIV' && (!vehicle.assignedDriverId || vehicle.assignedDriverId === driverId)
        )
        .sort((leftVehicle, rightVehicle) => leftVehicle.plateNumber.localeCompare(rightVehicle.plateNumber)),
    [driverId, vehiclesQuery.data]
  );

  const assignVehicleMutation = useMutation({
    mutationFn: async (vehicleId: string) => {
      if (!driverId) {
        throw new Error('ID-ul șoferului lipsește pentru alocarea vehiculului.');
      }

      return apiService.assignDriverVehicle(driverId, vehicleId);
    },
    onSuccess: () => {
      setOnboardingStatusSnapshot((currentStatus) =>
        currentStatus
          ? {
              ...currentStatus,
              currentStep: 4,
              resumeStep: 4,
              vehicleAssigned: true,
            }
          : currentStatus
      );
      setStep(4);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all }),
      ]);
    },
  });

  const stepFourStatus = onboardingStatusSnapshot?.driver.onboardingStatus ?? (step === 4 ? 'PENDING_REVIEW' : undefined);
  const personalDataDefaults = useMemo(
    () => mapDriverToPersonalDataDefaults(onboardingStatusSnapshot?.driver),
    [onboardingStatusSnapshot?.driver]
  );

  if (resumeDriverId && onboardingStatusQuery.isPending) {
    return <div className="empty-state">Se încarcă dosarul de înrolare salvat...</div>;
  }

  if (resumeDriverId && onboardingStatusQuery.isError) {
    return (
      <div className="field-error">
        {getErrorMessage(onboardingStatusQuery.error, 'Nu am putut relua dosarul de înrolare selectat.')}
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="wizard-steps">
        {DRIVER_ONBOARDING_STEPS.map((currentStep) => (
          <div
            key={currentStep.id}
            className={`wizard-step ${step === currentStep.id ? 'wizard-step-active' : ''} ${step > currentStep.id ? 'wizard-step-done' : ''}`.trim()}
          >
            <span className="wizard-step-dot">{step > currentStep.id ? '✓' : currentStep.id}</span>
            <span>{currentStep.label}</span>
          </div>
        ))}
      </div>

      {driverName ? (
        <div className="hero-kpi">
          <strong>Dosar curent</strong>
          <div className="muted">
            {driverName} {driverId ? `• ID ${driverId}` : ''}
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <PersonalDataStep
          onSubmit={async (values) => {
            if (driverId) {
              await updateOnboardingMutation.mutateAsync({
                driverId,
                payload: {
                  ...normalizePersonalDataPayload(values),
                  onboardingStep: 2,
                },
              });
              setStep(2);
              return;
            }

            await createDriverMutation.mutateAsync(values);
          }}
          isPending={createDriverMutation.isPending || updateOnboardingMutation.isPending}
          errorMessage={
            createDriverMutation.isError
              ? getErrorMessage(createDriverMutation.error, 'Nu am putut crea dosarul de înrolare.')
              : updateOnboardingMutation.isError
                ? getErrorMessage(updateOnboardingMutation.error, 'Nu am putut salva datele personale ale dosarului.')
                : null
          }
          defaultValues={personalDataDefaults}
          submitLabel={
            driverId ? 'Salvează datele personale' : 'Creează dosar de înrolare'
          }
        />
      ) : null}

      {step === 2 ? (
        <DocumentsStep
          documents={uploadedDocuments}
          drafts={documentDrafts}
          onDraftChange={(type, patch) =>
            setDocumentDrafts((currentDrafts) => ({
              ...currentDrafts,
              [type]: {
                ...currentDrafts[type],
                ...patch,
              },
            }))
          }
          onUpload={(type) => {
            void uploadDocumentMutation.mutateAsync({
              type,
              draft: documentDrafts[type],
            });
          }}
          onContinue={() => {
            void advanceToVehicleMutation.mutateAsync();
          }}
          uploadPendingFor={uploadDocumentMutation.isPending ? uploadDocumentMutation.variables?.type : undefined}
          uploadError={
            uploadDocumentMutation.isError
              ? getErrorMessage(uploadDocumentMutation.error, 'Nu am putut încărca documentul.')
              : advanceToVehicleMutation.isError
                ? getErrorMessage(advanceToVehicleMutation.error, 'Nu am putut avansa la atribuirea vehiculului.')
                : null
          }
        />
      ) : null}

      {step === 3 ? (
        <VehicleStep
          vehicles={availableVehicles}
          selectedVehicleId={selectedVehicleId}
          onSelectVehicle={setSelectedVehicleId}
          onAssign={() => {
            void assignVehicleMutation.mutateAsync(selectedVehicleId);
          }}
          isPending={assignVehicleMutation.isPending}
          isLoading={vehiclesQuery.isPending}
          errorMessage={
            assignVehicleMutation.isError
              ? getErrorMessage(assignVehicleMutation.error, 'Nu am putut aloca vehiculul pentru înrolare.')
              : vehiclesQuery.isError
                ? getErrorMessage(vehiclesQuery.error, 'Nu am putut încărca vehiculele disponibile.')
                : null
          }
        />
      ) : null}

      {step === 4 ? (
        <div className="stack">
          <div className="hero-kpi">
            <strong>
              {stepFourStatus === 'APPROVED'
                ? 'Șofer activat'
                : stepFourStatus === 'REJECTED'
                  ? 'Dosar respins'
                  : 'Dosarul a fost trimis la revizie'}
            </strong>
            {stepFourStatus === 'REJECTED' ? (
              <div className="muted">
                {onboardingStatusSnapshot?.driver.rejectionReason?.trim()
                  ? `Motiv respingere: ${onboardingStatusSnapshot.driver.rejectionReason}`
                  : 'Dosarul poate fi corectat și retrimis la revizie.'}
              </div>
            ) : stepFourStatus === 'APPROVED' ? (
              <div className="muted">Contul este activ și poate fi folosit în aplicația de șofer.</div>
            ) : (
              <div className="muted">
                Adminul poate aproba sau respinge contul după verificarea documentelor și a vehiculului alocat.
              </div>
            )}
          </div>
          <div className="panel-actions">
            {stepFourStatus === 'REJECTED' ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  void reopenRejectedDossierMutation.mutateAsync();
                }}
                disabled={reopenRejectedDossierMutation.isPending}
              >
                {reopenRejectedDossierMutation.isPending ? 'Se reia dosarul...' : 'Reia dosarul'}
              </Button>
            ) : null}
            <Button type="button" onClick={onClose}>
              Închide
            </Button>
          </div>
          {reopenRejectedDossierMutation.isError ? (
            <div className="field-error">
              {getErrorMessage(reopenRejectedDossierMutation.error, 'Nu am putut relua dosarul respins.')}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

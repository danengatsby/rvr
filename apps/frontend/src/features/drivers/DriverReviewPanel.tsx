import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Textarea } from '@/components/ui/Input';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Driver, DriverDocument } from '@/types/driver.types';
import { formatDate } from '@/utils/formatters';
import { getErrorMessage } from '@/utils/errors';
import {
  DRIVER_ONBOARDING_DOCUMENT_LABELS,
  isOnboardingDocumentType,
  type OnboardingDocumentType,
} from './driverOnboarding.constants';

type DriverReviewPanelProps = {
  driver: Driver;
};

type OnboardingDriverDocument = DriverDocument & {
  type: OnboardingDocumentType;
};

const formatOptionalDate = (value?: string) => (value ? formatDate(value) : 'nedefinit');

const openPreview = (url: string) => {
  const popup = window.open(url, '_blank', 'noopener,noreferrer');

  if (popup) {
    popup.focus();
  }
};

const isOnboardingDriverDocument = (document: DriverDocument): document is OnboardingDriverDocument =>
  isOnboardingDocumentType(document.type);

const DocumentPreviewCard = ({ driverId, document }: { driverId: string; document: OnboardingDriverDocument }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    let nextPreviewUrl: string | null = null;

    const loadPreview = async () => {
      try {
        const blob = await apiService.previewDriverDocument(driverId, document.id);

        if (!isMounted) {
          return;
        }

        nextPreviewUrl = URL.createObjectURL(blob);
        setPreviewUrl(nextPreviewUrl);
        setPreviewError(null);
      } catch (error) {
        if (!isMounted) {
          return;
        }

        setPreviewUrl(null);
        setPreviewError(getErrorMessage(error, 'Nu am putut încărca preview-ul documentului.'));
      }
    };

    void loadPreview();

    return () => {
      isMounted = false;

      if (nextPreviewUrl) {
        URL.revokeObjectURL(nextPreviewUrl);
      }
    };
  }, [document.id, driverId]);

  const mimeType = document.mimeType ?? '';
  const isPdf = mimeType.includes('pdf');
  const isImage = mimeType.startsWith('image/');

  return (
    <article className="driver-review-doc-card">
      <div className="driver-review-doc-head">
        <div>
          <strong>{DRIVER_ONBOARDING_DOCUMENT_LABELS[document.type]}</strong>
          <div className="muted">
            {document.fileName} • status {document.status ?? 'PENDING'}
          </div>
        </div>
        <Button type="button" variant="ghost" onClick={() => (previewUrl ? openPreview(previewUrl) : undefined)} disabled={!previewUrl}>
          Deschide
        </Button>
      </div>

      <div className="driver-review-preview-shell">
        {previewError ? <div className="field-error">{previewError}</div> : null}
        {!previewError && !previewUrl ? <div className="muted">Se încarcă preview-ul documentului...</div> : null}
        {previewUrl && isPdf ? <iframe title={document.fileName} className="driver-review-preview-frame" src={previewUrl} /> : null}
        {previewUrl && isImage ? <img className="driver-review-preview-image" src={previewUrl} alt={document.fileName} /> : null}
        {previewUrl && !isPdf && !isImage ? (
          <div className="muted">Fișierul nu poate fi randat inline. Deschide documentul pentru verificare.</div>
        ) : null}
      </div>

      <div className="driver-review-doc-meta">
        <span>Încărcat: {formatOptionalDate(document.uploadedAt)}</span>
        <span>Emis: {formatOptionalDate(document.issuedAt)}</span>
        <span>Expiră: {formatOptionalDate(document.expiresAt)}</span>
      </div>
      {document.rejectionNote ? <div className="field-error">{document.rejectionNote}</div> : null}
      {document.notes ? <div className="muted">{document.notes}</div> : null}
    </article>
  );
};

export const DriverReviewPanel = ({ driver }: DriverReviewPanelProps) => {
  const queryClient = useQueryClient();
  const [rejectionReason, setRejectionReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setRejectionReason(driver.rejectionReason ?? '');
    setLocalError(null);
  }, [driver.id, driver.rejectionReason]);

  const onboardingDocuments = useMemo(
    () =>
      (driver.documents ?? [])
        .filter(isOnboardingDriverDocument)
        .sort((leftDocument, rightDocument) => leftDocument.type.localeCompare(rightDocument.type)),
    [driver.documents]
  );

  const reviewMutation = useMutation({
    mutationFn: async (payload: { decision: 'APPROVE' | 'REJECT'; rejectionReason?: string }) =>
      apiService.reviewDriver(driver.id, payload),
    onSuccess: () => {
      setLocalError(null);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.drivers.pendingReview() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.summary() }),
      ]);
    },
  });

  const errorMessage =
    localError ??
    (reviewMutation.isError
      ? getErrorMessage(reviewMutation.error, 'Nu am putut salva decizia de review pentru șofer.')
      : null);

  return (
    <Card
      title={`${driver.fullName}`}
      description={`Dosar ${driver.onboardingStatus ?? 'PENDING_REVIEW'} • ${driver.email ?? 'fără email'} • ${driver.phone}`}
      actions={<span className="status-chip status-chip-pending">{driver.currentVehiclePlate ?? 'Vehicul nealocat'}</span>}
    >
      <div className="stack">
        <div className="hero-kpi">
          <strong>Revizie finală</strong>
          <div className="muted">
            Cont activ: {driver.isActive ? 'da' : 'nu'} • Vehicul curent: {driver.currentVehiclePlate ?? 'nealocat'}
          </div>
        </div>

        {onboardingDocuments.length ? (
          <div className="driver-review-docs">
            {onboardingDocuments.map((document) => (
              <DocumentPreviewCard key={document.id} driverId={driver.id} document={document} />
            ))}
          </div>
        ) : (
          <div className="empty-state">Șoferul nu are documente de onboarding disponibile pentru review.</div>
        )}

        <div className="field">
          <label htmlFor={`driver-review-reason-${driver.id}`}>Motiv respingere</label>
          <Textarea
            id={`driver-review-reason-${driver.id}`}
            placeholder="Completat doar dacă dosarul este respins."
            value={rejectionReason}
            onChange={(event) => setRejectionReason(event.target.value)}
            disabled={reviewMutation.isPending}
          />
        </div>

        <div className="panel-actions">
          <Button
            type="button"
            onClick={() => {
              void reviewMutation.mutateAsync({ decision: 'APPROVE' });
            }}
            disabled={reviewMutation.isPending}
          >
            {reviewMutation.isPending ? 'Se salvează...' : 'Activează șofer'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              if (!rejectionReason.trim()) {
                setLocalError('Motivul respingerii este obligatoriu.');
                return;
              }

              void reviewMutation.mutateAsync({
                decision: 'REJECT',
                rejectionReason: rejectionReason.trim(),
              });
            }}
            disabled={reviewMutation.isPending}
          >
            Respinge
          </Button>
        </div>

        {errorMessage ? <div className="field-error">{errorMessage}</div> : null}
      </div>
    </Card>
  );
};

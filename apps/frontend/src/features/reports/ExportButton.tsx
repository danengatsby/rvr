import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AccessNotice } from '@/components/shared/FeatureAccess';
import { Button } from '@/components/ui/Button';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { apiService } from '@/services/api';
import { getPremiumFeatureLockedMessage } from '@/utils/accessCopy';
import { getErrorMessage } from '@/utils/errors';

export const ExportButton = () => {
  const { hasPremiumReportsAccess } = useSessionAccess();
  const [jobId, setJobId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const exportMutation = useMutation({
    mutationFn: () => apiService.requestExport(),
    onSuccess: (job) => {
      setJobId(job.jobId);
      setSaveError(null);
    },
  });
  const exportStatusQuery = useQuery({
    queryKey: ['report-export-status', jobId],
    queryFn: () => apiService.getExportStatus(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'COMPLETED' ? false : 2_000;
    },
  });
  const exportStatus = exportStatusQuery.data ?? exportMutation.data;
  const isWorking =
    exportMutation.isPending ||
    exportStatus?.status === 'PENDING' ||
    exportStatus?.status === 'PROCESSING';
  const canSave = exportStatus?.status === 'COMPLETED' && Boolean(exportStatus.downloadUrl);
  const errorMessage = exportMutation.isError
    ? getErrorMessage(exportMutation.error, 'Nu am putut porni exportul.')
    : exportStatusQuery.isError
      ? getErrorMessage(exportStatusQuery.error, 'Nu am putut verifica statusul exportului.')
      : saveError;
  const handleSaveExport = async () => {
    if (!exportStatus?.downloadUrl) {
      return;
    }

    setSaveError(null);
    setIsSaving(true);

    try {
      const exportBlob = await apiService.downloadExport(exportStatus.downloadUrl);
      const fileName = exportStatus.downloadUrl.split('/').filter(Boolean).at(-1) ?? `${exportStatus.jobId}.pdf`;
      const objectUrl = URL.createObjectURL(exportBlob);
      const link = document.createElement('a');

      link.href = objectUrl;
      link.download = fileName;
      link.rel = 'noopener';
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setSaveError(getErrorMessage(error, 'Nu am putut descărca exportul generat.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (!hasPremiumReportsAccess) {
    return <AccessNotice message={getPremiumFeatureLockedMessage('reportPdfExport')} />;
  }

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Button type="button" onClick={() => exportMutation.mutate()} disabled={isWorking}>
          {isWorking ? 'Se generează PDF...' : 'Generează export PDF'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => void handleSaveExport()} disabled={!canSave || isSaving}>
          {isSaving ? 'Se descarcă PDF...' : 'Salvează PDF'}
        </Button>
        {exportStatus ? (
          <span className="muted">{exportStatus.status}</span>
        ) : null}
      </div>
      {errorMessage ? (
        <span className="field-error">{errorMessage}</span>
      ) : null}
      {exportStatusQuery.isFetching && exportStatus?.status !== 'COMPLETED' ? (
        <span className="muted">Verific statusul jobului în backend...</span>
      ) : null}
      {canSave ? (
        <span className="muted">Exportul PDF este gata și poate fi salvat local.</span>
      ) : null}
    </div>
  );
};

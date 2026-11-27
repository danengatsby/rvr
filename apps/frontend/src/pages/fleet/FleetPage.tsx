import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPageSections } from '@/app/router/routeMeta';
import { AccessNotice, PremiumFeatureButton } from '@/components/shared/FeatureAccess';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DocumentAlerts } from '@/features/fleet/DocumentAlerts';
import { VehicleDocumentUploadForm } from '@/features/fleet/VehicleDocumentUploadForm';
import { VehicleDetail } from '@/features/fleet/VehicleDetail';
import { VehicleForm } from '@/features/fleet/VehicleForm';
import { VehicleList } from '@/features/fleet/VehicleList';
import { useFleetPageState } from '@/features/fleet/hooks/useFleetPageState';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { getPremiumFeatureLockedMessage } from '@/utils/accessCopy';

const fleetSections = getAppPageSections('fleet');

export const FleetPage = () => {
  const { hasPremiumReportsAccess } = useSessionAccess();
  const {
    activeVehicle,
    fleetReportErrorMessage,
    fleetReportFileName,
    fleetReportMessage,
    fleetReportMutation,
    fleetReportUrl,
    handleDocumentUploaded,
    handleGenerateFleetReport,
    handleSaveFleetReport,
    handleVehicleSelect,
    handleVehicleSubmit,
    selectedDocumentType,
    selectedVehicle,
    setSelectedDocumentType,
    vehiclesQuery,
  } = useFleetPageState();

  return (
    <AppPageShell>
      <AppPageDataState
        isPending={vehiclesQuery.isPending}
        isError={vehiclesQuery.isError}
        error={vehiclesQuery.error}
      >
        <div className="stack">
          <Card
            title={fleetSections.list.title}
            description={fleetSections.list.description}
            actions={
              <div className="panel-actions">
                <PremiumFeatureButton
                  type="button"
                  variant="secondary"
                  onClick={handleGenerateFleetReport}
                  hasAccess={hasPremiumReportsAccess}
                  isBusy={fleetReportMutation.isPending}
                  lockedLabel="Raport premium"
                  idleLabel="Generează raport"
                  busyLabel="Se generează PDF..."
                />
                <Button type="button" onClick={handleSaveFleetReport} disabled={!fleetReportUrl || !fleetReportFileName}>
                  Salvează
                </Button>
              </div>
            }
          >
            <VehicleList vehicles={vehiclesQuery.data ?? []} onSelect={(vehicle) => handleVehicleSelect(vehicle.id)} />
            {!hasPremiumReportsAccess ? (
              <AccessNotice className="report-note" message={getPremiumFeatureLockedMessage('fleetPdfExport')} />
            ) : null}
            {fleetReportMessage ? <AccessNotice className="report-note" message={fleetReportMessage} /> : null}
            {fleetReportErrorMessage ? <AccessNotice className="report-note" tone="error" message={fleetReportErrorMessage} /> : null}
          </Card>

          <VehicleDetail
            vehicle={activeVehicle}
            documentType={selectedDocumentType}
            onDocumentTypeChange={setSelectedDocumentType}
          />

          <Card
            title={fleetSections.form.title}
            description={fleetSections.form.description}
            actions={
              <Button type="button" variant="secondary" onClick={() => handleVehicleSelect(null)}>
                Adaugă vehicul
              </Button>
            }
          >
            <VehicleForm vehicle={selectedVehicle} onSubmit={handleVehicleSubmit} />
          </Card>

          <Card
            title={fleetSections.documents.title}
            description={fleetSections.documents.description}
          >
            <VehicleDocumentUploadForm
              vehicle={activeVehicle}
              onUploaded={(vehicle, documentType) => handleDocumentUploaded(vehicle.id, documentType)}
            />
          </Card>

          <DocumentAlerts vehicles={vehiclesQuery.data ?? []} />
        </div>
      </AppPageDataState>
    </AppPageShell>
  );
};

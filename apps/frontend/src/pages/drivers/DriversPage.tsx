import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPageSections } from '@/app/router/routeMeta';
import { AccessNotice, PremiumFeatureButton } from '@/components/shared/FeatureAccess';
import { SectionDataState } from '@/components/shared/SectionDataState';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { DriverDocumentsUploadForm } from '@/features/drivers/DriverDocumentsUploadForm';
import { DriverForm } from '@/features/drivers/DriverForm';
import { DriverList } from '@/features/drivers/DriverList';
import { DriverOnboardingWizard } from '@/features/drivers/DriverOnboardingWizard';
import { DriverProfile } from '@/features/drivers/DriverProfile';
import { DriverRatingsPanel } from '@/features/drivers/DriverRatingsPanel';
import { DriverReviewPanel } from '@/features/drivers/DriverReviewPanel';
import { DriverStats } from '@/features/drivers/DriverStats';
import { useDriverLifecycleActions } from '@/features/drivers/hooks/useDriverLifecycleActions';
import { useDriversPageState } from '@/features/drivers/hooks/useDriversPageState';
import { useDriverReports } from '@/features/drivers/hooks/useDriverReports';
import { useSessionAccess } from '@/hooks/useSessionAccess';
import { getPremiumFeatureLockedMessage, getRoleFeatureLockedMessage } from '@/utils/accessCopy';
import { driverStatusLabel, labelFor } from '@/utils/labels';

const driverSections = getAppPageSections('drivers');

export const DriversPage = () => {
  const { hasPremiumReportsAccess } = useSessionAccess();
  const {
    activeDriver,
    activeTab,
    canReviewDrivers,
    canResumeOnboarding,
    closeOnboardingModal,
    driversQuery,
    handleCancelNewDriver,
    handleDriverSubmit,
    handleNewDriver,
    handleSelectDriver,
    isCreatingNewDriver,
    isOnboardingModalOpen,
    onboardingTargetDriverId,
    openOnboardingModal,
    pendingReviewQuery,
    setActiveTab,
    setSelectedDriver,
  } = useDriversPageState();

  const {
    generateDriversReport,
    generateDriverReport,
    saveReport,
    reportUrl,
    reportFileName,
    reportMessage,
    reportErrorMessage,
    isGeneratingDriversReport,
    isGeneratingDriverReport,
  } = useDriverReports({
    drivers: driversQuery.data,
    activeDriver,
  });

  const {
    activateDriver,
    deactivateDriver,
    archiveDriver,
    isActivating,
    isDeactivating,
    isArchiving,
    errorMessage: driverLifecycleErrorMessage,
  } = useDriverLifecycleActions({
    onDriverUpdated: setSelectedDriver,
  });

  return (
    <AppPageShell
      actions={
        <>
          <div className="panel-actions">
            <Button
              type="button"
              variant={activeTab === 'all-drivers' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('all-drivers')}
            >
              Toți șoferii
            </Button>
            {canReviewDrivers ? (
              <Button
                type="button"
                variant={activeTab === 'pending-review' ? 'primary' : 'secondary'}
                onClick={() => setActiveTab('pending-review')}
              >
                În review
              </Button>
            ) : null}
          </div>
          {canResumeOnboarding && activeDriver ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => openOnboardingModal(activeDriver.id)}
            >
              Continuă dosarul
            </Button>
          ) : null}
        </>
      }
    >
      {activeTab === 'all-drivers' ? (
        <AppPageDataState
          isPending={driversQuery.isPending}
          isError={driversQuery.isError}
          error={driversQuery.error}
        >
          <div className="stack">
            <Card
              title={driverSections.list.title}
              description={driverSections.list.description}
              actions={
                <div className="panel-actions">
                  <PremiumFeatureButton
                    type="button"
                    variant="secondary"
                    onClick={generateDriversReport}
                    hasAccess={hasPremiumReportsAccess}
                    isBusy={isGeneratingDriversReport}
                    lockedLabel="Raport premium"
                    idleLabel="Generează raport"
                    busyLabel="Se generează PDF..."
                  />
                  <Button type="button" onClick={saveReport} disabled={!reportUrl || !reportFileName}>
                    Salvează
                  </Button>
                </div>
              }
            >
              <DriverList drivers={driversQuery.data ?? []} onSelect={handleSelectDriver} />
              {!hasPremiumReportsAccess ? (
                <AccessNotice className="report-note" message={getPremiumFeatureLockedMessage('driversPdfExport')} />
              ) : null}
              {reportMessage ? <AccessNotice className="report-note" message={reportMessage} /> : null}
              {reportErrorMessage ? <AccessNotice className="report-note" tone="error" message={reportErrorMessage} /> : null}
            </Card>

            <DriverProfile
              driver={activeDriver}
              actions={
                <div className="panel-actions">
                  <PremiumFeatureButton
                    type="button"
                    variant="secondary"
                    onClick={() => generateDriverReport(activeDriver?.id)}
                    hasAccess={hasPremiumReportsAccess}
                    isBusy={isGeneratingDriverReport}
                    lockedLabel="Raport premium"
                    idleLabel="Generează raport"
                    busyLabel="Se generează PDF..."
                  />
                  <Button type="button" onClick={saveReport} disabled={!reportUrl || !reportFileName}>
                    Salvează
                  </Button>
                </div>
              }
            />

            <Card
              title={isCreatingNewDriver ? driverSections.formCreate.title : driverSections.formEdit.title}
              description={
                isCreatingNewDriver
                  ? driverSections.formCreate.description
                  : driverSections.formEdit.description
              }
            >
              <DriverForm
                driver={activeDriver}
                onSubmit={handleDriverSubmit}
                onNewDriver={handleNewDriver}
                onCancel={handleCancelNewDriver}
                isCreatingNewDriver={isCreatingNewDriver}
              />
            </Card>

            <Card
              title={driverSections.documents.title}
              description={
                activeDriver
                  ? `Încarcă avatarul și documentele scanate direct în recordul șoferului ${activeDriver.fullName}.`
                  : 'Selectează un șofer pentru a administra documentele și avatarul.'
              }
            >
              <DriverDocumentsUploadForm
                driver={activeDriver}
                onUpdated={(updatedDriver) => {
                  setSelectedDriver(updatedDriver);
                }}
              />
            </Card>

            <Card
              title={driverSections.account.title}
              description={
                activeDriver
                  ? `Status onboarding: ${activeDriver.onboardingStatus ?? 'nedefinit'} • Cont ${activeDriver.isActive ? 'activ' : 'inactiv'}`
                  : 'Selectează un șofer pentru acțiunile administrative de cont.'
              }
            >
              {activeDriver ? (
                <div className="stack">
                  <div className="hero-kpi">
                    <strong>{activeDriver.fullName}</strong>
                    <div className="muted">
                      {activeDriver.currentVehiclePlate ?? 'Fără vehicul'} • {labelFor(driverStatusLabel, activeDriver.status)}
                    </div>
                  </div>
                  <div className="panel-actions">
                    {canResumeOnboarding ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => openOnboardingModal(activeDriver.id)}
                      >
                        Continuă onboarding
                      </Button>
                    ) : null}
                    {canReviewDrivers ? (
                      <>
                        {activeDriver.isActive ? (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              if (!window.confirm(`Dezactivezi contul șoferului ${activeDriver.fullName}?`)) {
                                return;
                              }

                              void deactivateDriver(activeDriver.id);
                            }}
                            disabled={isDeactivating}
                          >
                            {isDeactivating ? 'Se dezactivează...' : 'Dezactivează'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => {
                              void activateDriver(activeDriver.id);
                            }}
                            disabled={isActivating}
                          >
                            {isActivating ? 'Se activează...' : 'Activează'}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            if (
                              !window.confirm(
                                `Arhivezi șoferul ${activeDriver.fullName}? Acțiunea dezactivează contul și eliberează identificatorii unici.`
                              )
                            ) {
                              return;
                            }

                            void archiveDriver(activeDriver.id);
                          }}
                          disabled={isArchiving}
                        >
                          {isArchiving ? 'Se arhivează...' : 'Arhivează'}
                        </Button>
                      </>
                    ) : null}
                  </div>
                  {!canReviewDrivers ? <AccessNotice message={getRoleFeatureLockedMessage('driverLifecycle')} /> : null}
                  {driverLifecycleErrorMessage ? <AccessNotice tone="error" message={driverLifecycleErrorMessage} /> : null}
                </div>
              ) : (
                <div className="empty-state">Selectează un șofer pentru a activa, dezactiva sau relua onboarding-ul.</div>
              )}
            </Card>

            <DriverStats driver={activeDriver} />
            <DriverRatingsPanel driverId={activeDriver?.id} />
          </div>
        </AppPageDataState>
      ) : !canReviewDrivers ? (
        <Card
          title={driverSections.reviewLocked.title}
          description={driverSections.reviewLocked.description}
        >
          <AccessNotice tone="empty" message={getRoleFeatureLockedMessage('driverReview')} />
        </Card>
      ) : (
        <SectionDataState
          isPending={pendingReviewQuery.isPending}
          isError={pendingReviewQuery.isError}
          error={pendingReviewQuery.error}
          loadingMessage="Se încarcă dosarele aflate în revizie..."
          errorFallbackMessage="Nu am putut încărca șoferii în așteptare pentru review."
          errorCardTitle={driverSections.reviewUnavailable.title}
          errorCardDescription={driverSections.reviewUnavailable.description}
        >
          {pendingReviewQuery.data?.length ? (
            <div className="stack">
              {pendingReviewQuery.data.map((driver) => (
                <DriverReviewPanel key={driver.id} driver={driver} />
              ))}
            </div>
          ) : (
            <Card
              title={driverSections.reviewEmpty.title}
              description={driverSections.reviewEmpty.description}
            >
              <div className="empty-state">Nu există șoferi cu status `PENDING_REVIEW`.</div>
            </Card>
          )}
        </SectionDataState>
      )}

      <Modal
        title={onboardingTargetDriverId ? 'Continuă onboarding șofer' : 'Onboarding șofer nou'}
        open={isOnboardingModalOpen}
        onClose={closeOnboardingModal}
      >
        <DriverOnboardingWizard
          onClose={closeOnboardingModal}
          resumeDriverId={onboardingTargetDriverId}
        />
      </Modal>
    </AppPageShell>
  );
};

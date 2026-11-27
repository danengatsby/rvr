import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPageSections } from '@/app/router/routeMeta';
import { Card } from '@/components/ui/Card';
import { ActiveRidesTable } from '@/features/dispatch/ActiveRidesTable';
import { DispatchQueuePanel } from '@/features/dispatch/DispatchQueuePanel';
import { DriverChat } from '@/features/dispatch/DriverChat';
import { LiveDriverMap } from '@/features/dispatch/LiveDriverMap';
import { RideAssignmentPanel } from '@/features/dispatch/RideAssignmentPanel';
import { RideCreateForm } from '@/features/dispatch/RideCreateForm';
import { RideHistoryDrawer } from '@/features/dispatch/RideHistoryDrawer';
import {
  dispatchRideStatusFilterLabels,
  dispatchRideStatusFilters,
  dispatchRideWaitFilterLabels,
  dispatchRideWaitFilters,
} from '@/features/dispatch/dispatchOverviewUi';
import { useDispatchPageState } from '@/features/dispatch/hooks/useDispatchPageState';
import { Select } from '@/components/ui/Input';

const dispatchSections = getAppPageSections('dispatch');

export const DispatchPage = () => {
  const {
    activeDrivers,
    activeRidesState,
    createRideMutation,
    driverFilter,
    driverFilterOptions,
    error,
    filteredActiveEmptyState,
    filteredDispatchRides,
    filteredPendingRides,
    filteredQueueEmptyState,
    hasError,
    historyRideId,
    isPending,
    overviewQuery,
    rideStatusFilter,
    rideStatusFilterCounts,
    rideWaitFilter,
    rideWaitFilterCounts,
    selectedRide,
    selectedRideId,
    updateHistoryRideId,
    updateDriverFilter,
    updateRideStatusFilter,
    updateRideWaitFilter,
    updateZoneFilter,
    updateSelectedRideId,
    zoneFilter,
    zoneFilterOptions,
  } = useDispatchPageState();

  return (
    <AppPageShell
      actions={
        <div className="dispatch-page-actions">
          <label className="dispatch-select-filter">
            <span>Status</span>
            <Select value={rideStatusFilter} onChange={(event) => updateRideStatusFilter(event.target.value as typeof rideStatusFilter)}>
              {dispatchRideStatusFilters.map((filter) => (
                <option key={filter} value={filter}>
                  {dispatchRideStatusFilterLabels[filter]} ({rideStatusFilterCounts[filter]})
                </option>
              ))}
            </Select>
          </label>
          <label className="dispatch-select-filter">
            <span>SLA așteptare</span>
            <Select value={rideWaitFilter} onChange={(event) => updateRideWaitFilter(event.target.value as typeof rideWaitFilter)}>
              {dispatchRideWaitFilters.map((filter) => (
                <option key={filter} value={filter}>
                  {dispatchRideWaitFilterLabels[filter]} ({rideWaitFilterCounts[filter]})
                </option>
              ))}
            </Select>
          </label>
          <label className="dispatch-select-filter">
            <span>Zonă</span>
            <Select value={zoneFilter} onChange={(event) => updateZoneFilter(event.target.value)}>
              {zoneFilterOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({option.count})
                </option>
              ))}
            </Select>
          </label>
          <label className="dispatch-select-filter">
            <span>Șofer</span>
            <Select value={driverFilter} onChange={(event) => updateDriverFilter(event.target.value)}>
              {driverFilterOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({option.count})
                </option>
              ))}
            </Select>
          </label>
        </div>
      }
    >
      <AppPageDataState isPending={isPending} isError={hasError} error={error}>
        <div className="dispatch-grid">
          <div className="dispatch-panel-full">
            <LiveDriverMap
              drivers={activeDrivers}
              overview={overviewQuery.data}
              hasOverviewError={overviewQuery.isError}
            />
          </div>
          <div className="dispatch-panel-full dispatch-widget-grid">
            <DispatchQueuePanel
              overview={overviewQuery.data}
              rides={filteredPendingRides}
              isPending={overviewQuery.isPending}
              isError={overviewQuery.isError}
              error={overviewQuery.error}
              selectedRideId={selectedRideId}
              onSelectRide={updateSelectedRideId}
              emptyStateMessage={filteredQueueEmptyState}
            />
            <RideAssignmentPanel
              overview={overviewQuery.data}
              selectedRide={selectedRide}
              isPending={overviewQuery.isPending}
              isError={overviewQuery.isError}
              error={overviewQuery.error}
            />
          </div>
          <div className="dispatch-panel-full">
            <Card
              title={dispatchSections.activeRides.title}
              description={dispatchSections.activeRides.description}
            >
              <ActiveRidesTable
                ridesState={activeRidesState}
                rides={filteredDispatchRides}
                assignmentRationaleByRideId={overviewQuery.data?.assignmentRationaleByRideId}
                selectedRideId={selectedRideId}
                onSelectRide={updateSelectedRideId}
                onOpenHistory={updateHistoryRideId}
                emptyStateMessage={filteredActiveEmptyState}
              />
            </Card>
          </div>
          <div className="dispatch-row">
            <Card
              title={dispatchSections.createRide.title}
              description={dispatchSections.createRide.description}
            >
              <RideCreateForm
                onCreate={async (payload) => {
                  await createRideMutation.mutateAsync(payload);
                }}
              />
            </Card>
            <Card
              title={dispatchSections.driverChat.title}
              description={dispatchSections.driverChat.description}
            >
              <DriverChat
                rides={filteredDispatchRides}
                selectedRideId={selectedRideId}
                onSelectRide={updateSelectedRideId}
              />
            </Card>
          </div>
        </div>
      </AppPageDataState>
      {historyRideId ? <RideHistoryDrawer rideId={historyRideId} onClose={() => updateHistoryRideId(undefined)} /> : null}
    </AppPageShell>
  );
};

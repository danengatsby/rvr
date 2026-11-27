import { AppPageDataState } from '@/app/layout/AppPageDataState';
import { AppPageShell } from '@/app/layout/AppPageShell';
import { getAppPageSections } from '@/app/router/routeMeta';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Input';
import { useRidesPageState } from '@/features/rides/hooks/useRidesPageState';
import { RidesTable } from '@/features/rides/RidesTable';
import { RideDetail } from '@/features/rides/RideDetail';
import { RideFilters } from '@/features/rides/RideFilters';

const ridesSections = getAppPageSections('rides');

export const RidesPage = () => {
  const {
    currentPage,
    hasActiveFilters,
    page,
    pageSize,
    rides,
    ridesPage,
    ridesQuery,
    search,
    selectedRide,
    setPage,
    setPageSize,
    setSearch,
    setSelectedRideId,
    setStatus,
    status,
    totalPages,
  } = useRidesPageState();

  return (
    <AppPageShell>
      <AppPageDataState
        isPending={ridesQuery.isPending}
        isError={ridesQuery.isError}
        error={ridesQuery.error}
      >
        <div className="content-grid">
          <div className="stack">
            <Card title={ridesSections.filters.title} description={ridesSections.filters.description}>
              <RideFilters status={status} search={search} onStatusChange={setStatus} onSearchChange={setSearch} />
            </Card>
            <Card title={ridesSections.table.title} description={ridesSections.table.description}>
              {ridesPage.total === 0 ? (
                <div className="empty-state">Nu există încă nicio cursă înregistrată.</div>
              ) : rides.length === 0 ? (
                <div className="empty-state">
                  {hasActiveFilters
                    ? 'Nicio cursă nu corespunde filtrelor selectate.'
                    : 'Nu există curse disponibile pentru afișare.'}
                </div>
              ) : (
                <>
                  <RidesTable
                    rides={rides}
                    selectedRideId={selectedRide?.id}
                    onSelect={(ride) => setSelectedRideId(ride.id)}
                  />
                  <div className="operations-pagination">
                    <span className="muted">
                      {ridesPage.total} curse, pagina {currentPage} din {totalPages}
                    </span>
                    <div className="action-buttons">
                      <label className="rides-page-size-control">
                        <span className="muted">Pe pagină</span>
                        <Select
                          value={String(pageSize)}
                          onChange={(event) => setPageSize(Number(event.target.value))}
                        >
                          <option value="25">25</option>
                          <option value="50">50</option>
                          <option value="100">100</option>
                        </Select>
                      </label>
                      <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(Math.max(1, page - 1))}>
                        Anterioară
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={currentPage >= totalPages}
                        onClick={() => setPage(page + 1)}
                      >
                        Următoarea
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </Card>
          </div>
          <RideDetail ride={selectedRide} />
        </div>
      </AppPageDataState>
    </AppPageShell>
  );
};

import { Input, Select } from '@/components/ui/Input';
import type { RideStatus } from '@/types/ride.types';
import { rideStatusLabel } from '@/utils/labels';

type RideFiltersProps = {
  status: RideStatus | '';
  search: string;
  onStatusChange: (value: RideStatus | '') => void;
  onSearchChange: (value: string) => void;
};

export const RideFilters = ({ status, search, onStatusChange, onSearchChange }: RideFiltersProps) => (
  <div className="form-grid">
    <div className="field">
      <label htmlFor="status-filter">Status</label>
      <Select
        id="status-filter"
        value={status}
        onChange={(event) => onStatusChange(event.target.value as RideStatus | '')}
      >
        <option value="">Toate</option>
        {(['PENDING', 'ASSIGNED', 'DRIVER_ON_WAY', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const).map((value) => (
          <option key={value} value={value}>
            {rideStatusLabel[value]}
          </option>
        ))}
      </Select>
    </div>
    <div className="field">
      <label htmlFor="search-filter">Adresă sau șofer</label>
      <Input id="search-filter" value={search} onChange={(event) => onSearchChange(event.target.value)} />
    </div>
  </div>
);

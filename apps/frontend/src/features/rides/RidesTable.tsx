import { DataTable, createColumnHelper } from '@/components/shared/DataTable';
import type { Ride } from '@/types/ride.types';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { labelFor, rideStatusLabel } from '@/utils/labels';

type RidesTableProps = {
  rides: Ride[];
  selectedRideId?: string;
  onSelect: (ride: Ride) => void;
};

const columnHelper = createColumnHelper<Ride>();

const columns = [
  columnHelper.accessor('id', {
    header: 'ID',
    cell: (info) => info.getValue(),
  }),
  columnHelper.accessor('status', {
    header: 'Status',
    cell: (info) => <span className={`status-chip status-chip-${info.getValue().toLowerCase()}`}>{labelFor(rideStatusLabel, info.getValue())}</span>,
  }),
  columnHelper.accessor('pickupAddress', {
    header: 'Ridicare',
    cell: (info) => info.getValue(),
  }),
  columnHelper.accessor('driverName', {
    header: 'Șofer',
    cell: (info) => info.getValue() ?? 'Nealocat',
  }),
  columnHelper.accessor('price', {
    header: 'Preț',
    cell: (info) => formatCurrency(info.getValue()),
  }),
  columnHelper.accessor('createdAt', {
    header: 'Creată',
    cell: (info) => formatDate(info.getValue()),
  }),
];

export const RidesTable = ({ rides, selectedRideId, onSelect }: RidesTableProps) => (
  <DataTable
    data={rides}
    columns={columns}
    onRowClick={onSelect}
    rowClassName={(ride) => (selectedRideId === ride.id ? 'ride-table-row-active' : '')}
    virtualized
    maxBodyHeight={560}
    rowHeight={74}
  />
);

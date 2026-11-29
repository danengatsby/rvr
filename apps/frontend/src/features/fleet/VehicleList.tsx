import { DataTable, createColumnHelper } from '@/components/shared/DataTable';
import type { Vehicle } from '@/types/vehicle.types';
import { formatDate } from '@/utils/formatters';
import { labelFor, vehicleStatusLabel } from '@/utils/labels';

type VehicleListProps = {
  vehicles: Vehicle[];
  onSelect: (vehicle: Vehicle) => void;
};

const columnHelper = createColumnHelper<Vehicle>();

const columns = [
  columnHelper.accessor('plateNumber', {
    header: 'Număr',
    cell: (info) => info.getValue(),
  }),
  columnHelper.accessor((row) => `${row.brand} ${row.model}`, {
    id: 'vehicle',
    header: 'Vehicul',
    cell: (info) => info.getValue(),
  }),
  columnHelper.accessor('status', {
    header: 'Status',
    cell: (info) => <span className={`status-chip status-chip-${info.getValue().toLowerCase()}`}>{labelFor(vehicleStatusLabel, info.getValue())}</span>,
  }),
  columnHelper.accessor('assignedDriverName', {
    header: 'Șofer alocat',
    cell: (info) => info.getValue() ?? 'Nealocat',
  }),
  columnHelper.accessor('itpExpiry', {
    header: 'ITP',
    cell: (info) => formatDate(info.getValue()),
  }),
];

export const VehicleList = ({ vehicles, onSelect }: VehicleListProps) => (
  <DataTable data={vehicles} columns={columns} onRowClick={onSelect} />
);

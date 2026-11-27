import { DataTable, createColumnHelper } from '@/components/shared/DataTable';
import type { Driver } from '@/types/driver.types';

type DriverListProps = {
  drivers: Driver[];
  onSelect: (driver: Driver) => void;
};

const columnHelper = createColumnHelper<Driver>();

const columns = [
  columnHelper.accessor('fullName', {
    header: 'Șofer',
    cell: (info) => info.getValue(),
  }),
  columnHelper.accessor('status', {
    header: 'Status',
    cell: (info) => <span className={`status-chip status-chip-${info.getValue().toLowerCase()}`}>{info.getValue()}</span>,
  }),
  columnHelper.accessor('currentVehiclePlate', {
    header: 'Vehicul',
    cell: (info) => info.getValue() ?? 'Nealocat',
  }),
  columnHelper.accessor('ratingAvg', {
    header: 'Rating',
    cell: (info) => info.getValue().toFixed(2),
  }),
  columnHelper.accessor('totalRides', {
    header: 'Curse totale',
    cell: (info) => info.getValue(),
  }),
];

export const DriverList = ({ drivers, onSelect }: DriverListProps) => (
  <DataTable data={drivers} columns={columns} onRowClick={onSelect} />
);

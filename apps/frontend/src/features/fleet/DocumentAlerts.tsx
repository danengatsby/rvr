import { Card } from '@/components/ui/Card';
import type { Vehicle } from '@/types/vehicle.types';
import { formatDate } from '@/utils/formatters';

type DocumentAlertsProps = {
  vehicles: Vehicle[];
};

export const DocumentAlerts = ({ vehicles }: DocumentAlertsProps) => {
  const alerts = vehicles.filter((vehicle) => {
    const itpDays = Math.round(
      (new Date(vehicle.itpExpiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    );
    const rcaDays = Math.round(
      (new Date(vehicle.rcaExpiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    );

    return itpDays <= 30 || rcaDays <= 30;
  });

  return (
    <Card title="Alerte documente vehicule" description="ITP, RCA și revizii care cer acțiune">
      {alerts.length === 0 ? (
        <div className="empty-state">Nu există documente cu expirare apropiată.</div>
      ) : (
        <ul className="list">
          {alerts.map((vehicle) => (
            <li key={vehicle.id}>
              {vehicle.plateNumber} • ITP {formatDate(vehicle.itpExpiry)} • RCA {formatDate(vehicle.rcaExpiry)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};

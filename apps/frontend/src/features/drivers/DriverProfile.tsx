import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import type { Driver } from '@/types/driver.types';
import { formatCurrency, formatDate, formatDistance } from '@/utils/formatters';

type DriverProfileProps = {
  driver?: Driver | null;
  actions?: ReactNode;
};

export const DriverProfile = ({ driver, actions }: DriverProfileProps) => {
  if (!driver) {
    return <div className="empty-state">Selectează un șofer pentru profilul complet.</div>;
  }

  return (
    <Card
      title={`Șofer: ${driver.fullName}`}
      description={`Permis ${driver.licenseNumber} • ${driver.licenseCategory}`}
      actions={actions}
    >
      <div className="panel-grid-2">
        <div>
          <strong>Telefon</strong>
          <div className="muted">{driver.phone}</div>
        </div>
        <div>
          <strong>Status</strong>
          <div className="muted">{driver.status}</div>
        </div>
        <div>
          <strong>Vehicul curent</strong>
          <div className="muted">{driver.currentVehiclePlate ?? 'Nealocat'}</div>
        </div>
        <div>
          <strong>Expirare permis</strong>
          <div className="muted">{formatDate(driver.licenseExpiry)}</div>
        </div>
        <div>
          <strong>Curse totale</strong>
          <div className="muted">{driver.totalRides}</div>
        </div>
        <div>
          <strong>Kilometri</strong>
          <div className="muted">{formatDistance(driver.totalKm)}</div>
        </div>
        <div>
          <strong>Venit azi</strong>
          <div className="muted">{formatCurrency(driver.revenueToday ?? 0)}</div>
        </div>
        <div>
          <strong>Angajat din</strong>
          <div className="muted">{formatDate(driver.hiredAt)}</div>
        </div>
        <div>
          <strong>Avatar</strong>
          <div className="muted">{driver.avatar?.fileName ?? 'Neîncărcat'}</div>
        </div>
        <div>
          <strong>Documente șofer</strong>
          <div className="muted">{driver.documents?.length ?? 0} fișiere</div>
        </div>
      </div>
    </Card>
  );
};

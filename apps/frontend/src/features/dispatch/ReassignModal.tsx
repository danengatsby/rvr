import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { apiService } from '@/services/api';
import { queryKeys } from '@/shared/queryKeys';
import type { Driver } from '@/types/driver.types';
import type { Ride } from '@/types/ride.types';
import { getErrorMessage } from '@/utils/errors';

const REASSIGN_REASONS = [
  'Șofer indisponibil brusc',
  'Problemă mecanică vehicul',
  'Cerere client',
  'Zonă inaccesibilă',
  'Alt motiv operațional',
] as const;

type ReassignModalProps = {
  ride: Ride;
  onConfirm: (driverId: string, reason: string) => void;
  onClose: () => void;
  isLoading: boolean;
};

export const ReassignModal = ({ ride, onConfirm, onClose, isLoading }: ReassignModalProps) => {
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [reason, setReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const availableDriversQuery = useQuery({
    queryKey: queryKeys.drivers.available(),
    queryFn: () => apiService.getAvailableDrivers(),
  });

  const availableDrivers = useMemo(
    () => (availableDriversQuery.data ?? []).filter((driver) => driver.id !== ride.driverId),
    [availableDriversQuery.data, ride.driverId]
  );
  const finalReason = reason === 'Alt motiv operațional' ? customReason.trim() : reason;

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Reasignează cursa" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Reasignează cursa</h3>
            <p className="muted">Cursa {ride.id.slice(-6).toUpperCase()} • {ride.pickupAddress}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label htmlFor="ride-reassign-driver">Șofer disponibil</label>
            <Select
              id="ride-reassign-driver"
              value={selectedDriverId}
              onChange={(event) => setSelectedDriverId(event.target.value)}
              disabled={isLoading || availableDriversQuery.isPending}
            >
              <option value="">Selectează șoferul...</option>
              {availableDrivers.map((driver: Driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.fullName} {driver.currentVehiclePlate ? `— ${driver.currentVehiclePlate}` : ''}
                </option>
              ))}
            </Select>
            {availableDriversQuery.isPending ? <span className="muted">Se încarcă șoferii disponibili...</span> : null}
            {availableDriversQuery.isError ? (
              <span className="field-error">
                {getErrorMessage(availableDriversQuery.error, 'Nu am putut încărca șoferii disponibili.')}
              </span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="ride-reassign-reason">Motiv reasignare</label>
            <Select
              id="ride-reassign-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={isLoading}
            >
              <option value="">Selectează motivul...</option>
              {REASSIGN_REASONS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </Select>
          </div>

          {reason === 'Alt motiv operațional' ? (
            <div className="field">
              <label htmlFor="ride-reassign-custom-reason">Detalii operaționale</label>
              <Textarea
                id="ride-reassign-custom-reason"
                value={customReason}
                onChange={(event) => setCustomReason(event.target.value)}
                rows={3}
                disabled={isLoading}
                placeholder="Descrie motivul reasignării..."
              />
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="ride-reassign-current-driver">Șofer curent</label>
            <Input
              id="ride-reassign-current-driver"
              value={ride.driverName ?? 'Nealocat'}
              readOnly
              disabled
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-outline" onClick={onClose}>
            Anulează
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!selectedDriverId || !finalReason || isLoading}
            onClick={() => onConfirm(selectedDriverId, finalReason)}
          >
            {isLoading ? 'Se procesează...' : 'Confirmă reasignarea'}
          </button>
        </div>
      </div>
    </div>
  );
};

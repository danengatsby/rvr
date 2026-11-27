import { useState } from 'react';
import { RIDE_CANCEL_REASON_LABELS, RIDE_CANCEL_REASONS, type RideCancelReason } from '@taxi/shared';
import { Select, Textarea } from '@/components/ui/Input';
import type { Ride } from '@/types/ride.types';

type CancelModalProps = {
  ride: Ride;
  onConfirm: (payload: { reason: RideCancelReason; notes?: string }) => void;
  onClose: () => void;
  isLoading: boolean;
};

export const CancelModal = ({ ride, onConfirm, onClose, isLoading }: CancelModalProps) => {
  const [reason, setReason] = useState<RideCancelReason | ''>('');
  const [notes, setNotes] = useState('');

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal modal-danger"
        role="dialog"
        aria-modal="true"
        aria-label="Anulează cursa"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Anulează cursa</h3>
            <p className="muted">Cursa {ride.id.slice(-6).toUpperCase()} • {ride.pickupAddress}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-body">
          <p className="warning-text">
            Acțiunea eliberează șoferul curent și marchează cursa ca anulată operațional.
          </p>

          <div className="field">
            <label htmlFor="ride-cancel-reason">Motiv anulare</label>
            <Select
              id="ride-cancel-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value as RideCancelReason | '')}
              disabled={isLoading}
            >
              <option value="">Selectează motivul...</option>
              {RIDE_CANCEL_REASONS.map((entry) => (
                <option key={entry} value={entry}>
                  {RIDE_CANCEL_REASON_LABELS[entry]}
                </option>
              ))}
            </Select>
          </div>

          <div className="field">
            <label htmlFor="ride-cancel-notes">Note operaționale</label>
            <Textarea
              id="ride-cancel-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              disabled={isLoading}
              placeholder="Detalii suplimentare pentru audit și istoric..."
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-outline" onClick={onClose}>
            Înapoi
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={!reason || isLoading}
            onClick={() => {
              if (!reason) {
                return;
              }

              onConfirm({ reason, notes: notes.trim() || undefined });
            }}
          >
            {isLoading ? 'Se procesează...' : 'Confirmă anularea'}
          </button>
        </div>
      </div>
    </div>
  );
};

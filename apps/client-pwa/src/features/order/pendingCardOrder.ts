import type { RideRouteInput } from '@/services/api';

const STORAGE_KEY = 'rvr-pending-card-order';

export type PendingCardOrder = {
  route: RideRouteInput;
  notes?: string;
};

/**
 * Some banks confirm the card on their own page and redirect back. The order is kept here so
 * the app can place it after the redirect (App reads it when it sees ?cardHold=1).
 */
export const savePendingCardOrder = (order: PendingCardOrder) => {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(order));
};

export const readPendingCardOrder = (): PendingCardOrder | null => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingCardOrder) : null;
  } catch {
    return null;
  }
};

export const clearPendingCardOrder = () => {
  sessionStorage.removeItem(STORAGE_KEY);
};

import { useEffect, useMemo, useRef, useState } from 'react';
import { LOCATION_QUEUE_NAME, STATUS_QUEUE_NAME } from '@/pwa/constants';
import { countPendingLocationEntries } from '@/pwa/storage';

const MANUAL_SYNC_RESET_MS = 5000;

const registerBackgroundSync = async (registration: ServiceWorkerRegistration, queueName: string) => {
  if ('sync' in registration && registration.sync) {
    try {
      await registration.sync.register(`workbox-background-sync:${queueName}`);
    } catch {
      // Ignore background sync registration failures and fall back to a direct replay message.
    }
  }
};

const triggerQueuedSync = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const registration = await navigator.serviceWorker.ready.catch(() => null);

  if (!registration) {
    return;
  }

  await Promise.all([
    registerBackgroundSync(registration, LOCATION_QUEUE_NAME),
    registerBackgroundSync(registration, STATUS_QUEUE_NAME),
  ]);

  registration.active?.postMessage({
    type: 'DRIVER_SW_REPLAY_QUEUES',
  });
};

export const useNetworkStatus = () => {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [wasOffline, setWasOffline] = useState(false);
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [pendingLocationCount, setPendingLocationCount] = useState(0);
  const resetTimerRef = useRef<number | null>(null);

  const refreshPendingLocationCount = useMemo(
    () => async () => {
      setPendingLocationCount(await countPendingLocationEntries());
    },
    []
  );

  useEffect(() => {
    void refreshPendingLocationCount();
  }, [refreshPendingLocationCount]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setWasOffline(true);
      setOfflineSince(null);
      void refreshPendingLocationCount();
      void triggerQueuedSync();

      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }

      resetTimerRef.current = window.setTimeout(() => {
        setWasOffline(false);
      }, MANUAL_SYNC_RESET_MS);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setOfflineSince((current) => current ?? new Date().toISOString());
      void refreshPendingLocationCount();
    };

    const handleBufferUpdated = () => {
      void refreshPendingLocationCount();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('driver:gps-buffer-updated', handleBufferUpdated as EventListener);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('driver:gps-buffer-updated', handleBufferUpdated as EventListener);

      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, [refreshPendingLocationCount]);

  return {
    isOnline,
    wasOffline,
    offlineSince,
    pendingLocationCount,
    refreshPendingLocationCount,
  };
};

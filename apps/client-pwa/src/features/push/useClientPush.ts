import { useCallback, useEffect, useState } from 'react';
import type { ClientAppConfig } from '@taxi/shared';
import { apiService } from '@/services/api';

const urlBase64ToUint8Array = (value: string) => {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);

  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
};

const isSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhones deliver web push only to apps added to the home screen. */
export const isIosBrowserTab = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches;

export const useClientPush = (config: ClientAppConfig | undefined) => {
  const supported = isSupported() && Boolean(config?.pushEnabled && config.pushPublicKey);
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification === 'undefined' ? 'default' : Notification.permission
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supported) {
      return;
    }

    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setEnabled(Boolean(subscription)))
      .catch(() => setEnabled(false));
  }, [supported]);

  const enable = useCallback(async () => {
    if (!supported || !config?.pushPublicKey) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result !== 'granted') {
        setError('Notificările sunt blocate. Le poți permite din setările browserului.');
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(config.pushPublicKey),
        }));

      await apiService.savePushSubscription(subscription.toJSON());
      setEnabled(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nu am putut activa notificările.');
    } finally {
      setBusy(false);
    }
  }, [config?.pushPublicKey, supported]);

  const disable = useCallback(async () => {
    setBusy(true);
    setError('');

    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        await apiService.deletePushSubscription(subscription.endpoint).catch(() => undefined);
        await subscription.unsubscribe();
      }

      setEnabled(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nu am putut opri notificările.');
    } finally {
      setBusy(false);
    }
  }, []);

  return { supported, enabled, permission, busy, error, enable, disable };
};

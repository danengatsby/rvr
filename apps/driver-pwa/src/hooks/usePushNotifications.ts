import { useEffect, useState } from 'react';
import { apiService } from '@/services/api';
import {
  browserSupportsPush,
  ensureDriverServiceWorker,
  getExistingPushSubscription,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/services/push-notifications';

type PushState = {
  supported: boolean;
  configured: boolean;
  enabled: boolean;
  permission: NotificationPermission;
  isLoading: boolean;
  error: string | null;
};

const getPermission = (): NotificationPermission =>
  typeof Notification === 'undefined' ? 'default' : Notification.permission;

const initialState = (): PushState => ({
  supported: browserSupportsPush(),
  configured: false,
  enabled: false,
  permission: getPermission(),
  isLoading: false,
  error: null,
});

export const usePushNotifications = (accessToken?: string | null) => {
  const [state, setState] = useState<PushState>(initialState);

  useEffect(() => {
    if (!accessToken) {
      setState(initialState());
      return;
    }

    if (!browserSupportsPush()) {
      setState({
        supported: false,
        configured: false,
        enabled: false,
        permission: 'default',
        isLoading: false,
        error: null,
      });
      return;
    }

    let cancelled = false;

    const bootstrap = async () => {
      setState((current) => ({
        ...current,
        supported: true,
        permission: getPermission(),
        isLoading: true,
        error: null,
      }));

      try {
        await ensureDriverServiceWorker();
        const config = await apiService.getPushConfig();

        if (cancelled) {
          return;
        }

        if (!config.enabled || !config.publicKey) {
          setState((current) => ({
            ...current,
            configured: false,
            enabled: false,
            permission: getPermission(),
            isLoading: false,
            error: null,
          }));
          return;
        }

        const subscription = await getExistingPushSubscription();

        if (subscription) {
          await apiService.savePushSubscription(subscription);
        }

        if (cancelled) {
          return;
        }

        setState((current) => ({
          ...current,
          configured: true,
          enabled: Boolean(subscription),
          permission: getPermission(),
          isLoading: false,
          error: null,
        }));
      } catch (error) {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            supported: browserSupportsPush(),
            configured: false,
            enabled: false,
            permission: getPermission(),
            isLoading: false,
            error: error instanceof Error ? error.message : 'Nu am putut inițializa notificările push.',
          }));
        }
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  return {
    ...state,
    enablePush: async () => {
      if (!accessToken) {
        throw new Error('Sesiunea nu este activă.');
      }

      setState((current) => ({
        ...current,
        isLoading: true,
        error: null,
      }));

      try {
        if (!browserSupportsPush()) {
          throw new Error('Browserul curent nu suportă Web Push.');
        }

        const config = await apiService.getPushConfig();

        if (!config.enabled || !config.publicKey) {
          throw new Error('Serverul nu are configurate cheile VAPID pentru push notifications.');
        }

        const permission = await Notification.requestPermission();

        if (permission !== 'granted') {
          throw new Error('Permisiunea pentru notificări a fost refuzată.');
        }

        const subscription = await subscribeToPush(config.publicKey);
        await apiService.savePushSubscription(subscription);

        setState({
          supported: true,
          configured: true,
          enabled: true,
          permission,
          isLoading: false,
          error: null,
        });
      } catch (error) {
        setState((current) => ({
          ...current,
          permission: getPermission(),
          isLoading: false,
          error: error instanceof Error ? error.message : 'Nu am putut activa notificările push.',
        }));
      }
    },
    disablePush: async () => {
      setState((current) => ({
        ...current,
        isLoading: true,
        error: null,
      }));

      try {
        const subscription = await unsubscribeFromPush();

        if (subscription) {
          await apiService.deletePushSubscription(subscription.endpoint);
        }

        setState((current) => ({
          ...current,
          enabled: false,
          permission: getPermission(),
          isLoading: false,
          error: null,
        }));
      } catch (error) {
        setState((current) => ({
          ...current,
          permission: getPermission(),
          isLoading: false,
          error: error instanceof Error ? error.message : 'Nu am putut dezactiva notificările push.',
        }));
      }
    },
  };
};

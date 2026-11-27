import type { NotificationRecord } from '@taxi/shared';

const serviceWorkerUrl = '/driver-sw.js';

export type PushSubscriptionPayload = {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
};

export const browserSupportsPush = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'PushManager' in window &&
  'serviceWorker' in navigator;

const urlBase64ToUint8Array = (base64String: string) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);

  return Uint8Array.from(rawData, (character) => character.charCodeAt(0));
};

export const ensureDriverServiceWorker = async () => {
  if (!browserSupportsPush()) {
    throw new Error('Browserul curent nu suportă service worker și Web Push.');
  }

  const existingRegistration = await navigator.serviceWorker.getRegistration();

  if (existingRegistration) {
    await navigator.serviceWorker.ready;
    return existingRegistration;
  }

  const registration = await navigator.serviceWorker.register(serviceWorkerUrl);
  await navigator.serviceWorker.ready;
  return registration;
};

const toPushSubscriptionPayload = (subscription: PushSubscription): PushSubscriptionPayload => {
  const payload = subscription.toJSON();

  if (!payload.endpoint || !payload.keys?.p256dh || !payload.keys.auth) {
    throw new Error('Subscription-ul browserului este incomplet și nu poate fi salvat.');
  }

  return {
    endpoint: payload.endpoint,
    expirationTime: payload.expirationTime ?? null,
    keys: {
      p256dh: payload.keys.p256dh,
      auth: payload.keys.auth,
    },
  };
};

export const getExistingPushSubscription = async () => {
  const registration = await ensureDriverServiceWorker();
  const subscription = await registration.pushManager.getSubscription();

  return subscription ? toPushSubscriptionPayload(subscription) : null;
};

export const subscribeToPush = async (publicKey: string) => {
  const registration = await ensureDriverServiceWorker();
  const existingSubscription = await registration.pushManager.getSubscription();

  if (existingSubscription) {
    return toPushSubscriptionPayload(existingSubscription);
  }

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  return toPushSubscriptionPayload(subscription);
};

export const unsubscribeFromPush = async () => {
  const registration = await ensureDriverServiceWorker();
  const subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    return null;
  }

  const payload = toPushSubscriptionPayload(subscription);
  await subscription.unsubscribe();
  return payload;
};

export const showBackgroundNotification = async (notification: NotificationRecord) => {
  if (
    !browserSupportsPush() ||
    Notification.permission !== 'granted' ||
    typeof document === 'undefined' ||
    document.visibilityState === 'visible'
  ) {
    return;
  }

  const registration = await navigator.serviceWorker.ready.catch(() => null);

  if (!registration) {
    return;
  }

  await registration.showNotification(notification.title, {
    body: notification.body,
    tag: `notification:${notification.id}`,
    data: {
      ...notification.data,
      notificationId: notification.id,
      type: notification.type,
      url: typeof notification.data?.rideId === 'string' ? `/?rideId=${encodeURIComponent(notification.data.rideId)}` : '/',
    },
  });
};

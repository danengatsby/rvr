/// <reference lib="webworker" />

import { BackgroundSyncPlugin, Queue } from 'workbox-background-sync';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import type { DriverSwMessage } from '@/pwa/constants';
import { LOCATION_QUEUE_NAME, STATUS_QUEUE_NAME } from '@/pwa/constants';
import { readServiceWorkerAccessToken, saveServiceWorkerAccessToken } from '@/pwa/storage';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{
    url: string;
    revision: string | null;
  }>;
};

const DRIVER_IMAGE_CACHE_NAME = 'driver-images-cache-v1';
const DRIVER_STYLE_CACHE_NAME = 'driver-style-cache-v1';
const DRIVER_FONT_CACHE_NAME = 'driver-font-cache-v1';
const NOTIFICATION_ICON = '/icons/icon-192.png';
const NOTIFICATION_BADGE = '/icons/icon-192.png';

self.skipWaiting();
clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

const allowedCacheNames = new Set([
  DRIVER_IMAGE_CACHE_NAME,
  DRIVER_STYLE_CACHE_NAME,
  DRIVER_FONT_CACHE_NAME,
]);

const replayQueuedRequests = async (queue: Queue) => {
  let entry = await queue.shiftRequest();

  while (entry) {
    const currentEntry = entry;
    try {
      let response = await fetch(currentEntry.request.clone(), { credentials: 'include' });

      if (response.status === 401) {
        const refreshResponse = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        const refreshPayload = refreshResponse.ok
          ? ((await refreshResponse.json()) as { data?: { accessToken?: unknown } })
          : null;
        const accessToken = refreshPayload?.data?.accessToken;

        if (typeof accessToken === 'string' && accessToken.length > 0) {
          await saveServiceWorkerAccessToken(accessToken);
          const headers = new Headers(currentEntry.request.headers);
          headers.set('Authorization', `Bearer ${accessToken}`);
          const retryRequest = new Request(currentEntry.request.clone(), { headers, credentials: 'include' });
          response = await fetch(retryRequest);
        } else {
          await announceQueuedRequestFailure(
            'Sesiunea a expirat. Acțiunea offline a fost anulată; autentifică-te și verifică starea cursei.'
          );
          entry = await queue.shiftRequest();
          continue;
        }
      }

      if (!response.ok) {
        if ([408, 425, 429].includes(response.status) || response.status >= 500) {
          await queue.unshiftRequest(currentEntry);
          throw new Error(`Retryable queued request response: ${response.status}`);
        }

        await announceQueuedRequestFailure(
          `Serverul a respins o acțiune offline (HTTP ${response.status}). Verifică starea cursei înainte să încerci din nou.`
        );
      }
    } catch (error) {
      if (!(error instanceof Error && error.message.startsWith('Retryable queued request response:'))) {
        await queue.unshiftRequest(currentEntry);
      }
      throw error;
    }

    entry = await queue.shiftRequest();
  }
};

const announceQueuedRequestFailure = async (message: string) => {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    client.postMessage({ type: 'DRIVER_SW_SYNC_FAILED', message } satisfies DriverSwMessage);
  }
};

const createSyncPlugin = (queueName: string, maxRetentionTime: number) =>
  new BackgroundSyncPlugin(queueName, {
    maxRetentionTime,
    async onSync({ queue }) {
      await replayQueuedRequests(queue);
    },
  });

const locationSyncPlugin = createSyncPlugin(LOCATION_QUEUE_NAME, 60);
const statusSyncPlugin = createSyncPlugin(STATUS_QUEUE_NAME, 120);

const getPluginQueue = (plugin: BackgroundSyncPlugin) => (plugin as unknown as { queue: Queue }).queue;

const locationQueue = getPluginQueue(locationSyncPlugin);
const statusQueue = getPluginQueue(statusSyncPlugin);

const clearQueue = async (queue: Queue) => {
  while (await queue.shiftRequest()) {
    // Shift each persisted request until the queue is empty.
  }
};

const focusOrOpenClient = async (targetUrl: string) => {
  const matchedClients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  for (const client of matchedClients) {
    if ('focus' in client) {
      await client.focus();

      if ('navigate' in client) {
        try {
          await client.navigate(targetUrl);
        } catch {
          // Keep the focused client available even if navigation fails.
        }
      }

      return;
    }
  }

  if (self.clients.openWindow) {
    await self.clients.openWindow(targetUrl);
  }
};

const parsePushPayload = (event: PushEvent) => {
  if (!event.data) {
    return {};
  }

  try {
    return event.data.json() as Record<string, unknown>;
  } catch {
    return {
      title: 'RVR Taxi Șofer',
      body: event.data.text(),
    };
  }
};

const getNotificationUrl = (data: Record<string, unknown>) =>
  typeof data.url === 'string' && data.url.length > 0 ? data.url : '/';

const postRideAction = async (rideId: string, action: 'accept' | 'reject') => {
  const accessToken = await readServiceWorkerAccessToken();

  if (!accessToken) {
    throw new Error('Missing service worker access token.');
  }

  const response = await fetch(`/api/driver/rides/${rideId}/${action}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(`Ride action failed with HTTP ${response.status}.`);
  }
};

registerRoute(
  ({ url, request }) =>
    request.method === 'POST' &&
    url.origin === self.location.origin &&
    (url.pathname === '/api/driver/location' || url.pathname === '/api/driver/location/batch'),
  new NetworkOnly({
    plugins: [locationSyncPlugin],
  }),
  'POST'
);

registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin &&
    url.pathname.startsWith('/api/driver') &&
    request.method !== 'GET' &&
    !url.pathname.startsWith('/api/driver/location') &&
    !url.pathname.startsWith('/api/driver/push/'),
  new NetworkOnly({
    plugins: [statusSyncPlugin],
  }),
  'POST'
);

registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin &&
    url.pathname.startsWith('/api/driver') &&
    request.method === 'PUT',
  new NetworkOnly({
    plugins: [statusSyncPlugin],
  }),
  'PUT'
);

registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: DRIVER_IMAGE_CACHE_NAME,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 24 * 60 * 60,
      }),
    ],
  })
);

registerRoute(
  ({ request }) => request.destination === 'style',
  new StaleWhileRevalidate({
    cacheName: DRIVER_STYLE_CACHE_NAME,
  })
);

registerRoute(
  ({ request }) => request.destination === 'font',
  new StaleWhileRevalidate({
    cacheName: DRIVER_FONT_CACHE_NAME,
  })
);

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheKeys = await caches.keys();

      await Promise.all(
        cacheKeys
          .filter((cacheName) => !allowedCacheNames.has(cacheName) && !cacheName.includes('workbox-precache'))
          .map((cacheName) => caches.delete(cacheName))
      );

      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        return await fetch(event.request);
      } catch {
        return (await caches.match('/offline.html')) ?? Response.error();
      }
    })()
  );
});

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  const message = event.data as DriverSwMessage | undefined;

  if (!message) {
    return;
  }

  if (message.type === 'DRIVER_SW_SYNC_ACCESS_TOKEN') {
    event.waitUntil(saveServiceWorkerAccessToken(message.accessToken));
    return;
  }

  if (message.type === 'DRIVER_SW_REPLAY_QUEUES') {
    event.waitUntil(
      Promise.all([replayQueuedRequests(locationQueue), replayQueuedRequests(statusQueue)]).catch(() => undefined)
    );
    return;
  }

  if (message.type === 'DRIVER_SW_CLEAR_QUEUES') {
    event.waitUntil(
      Promise.all([clearQueue(locationQueue), clearQueue(statusQueue), saveServiceWorkerAccessToken(null)])
    );
  }
});

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event);
  const data = (payload.data as Record<string, unknown> | undefined) ?? {};
  const title = (payload.title as string | undefined) || 'RVR Taxi Șofer';
  const rideId = typeof data.rideId === 'string' ? data.rideId : undefined;
  const notificationOptions = {
    body: (payload.body as string | undefined) || 'Ai o actualizare nouă în aplicația șoferului.',
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    tag: 'ride-offer',
    data: {
      ...data,
      rideId,
      url: getNotificationUrl(data),
    },
    actions: rideId
      ? [
          {
            action: 'accept',
            title: 'Acceptă',
          },
          {
            action: 'reject',
            title: 'Refuză',
          },
        ]
      : [],
    requireInteraction: true,
    vibrate: [120, 60, 120],
  } as NotificationOptions;

  event.waitUntil(
    self.registration.showNotification(title, notificationOptions)
  );
});

self.addEventListener('notificationclick', (event) => {
  const rideId = typeof event.notification.data?.rideId === 'string' ? event.notification.data.rideId : undefined;
  const targetUrl = new URL(getNotificationUrl(event.notification.data ?? {}), self.location.origin).href;

  event.notification.close();
  event.waitUntil(
    (async () => {
      if (rideId && (event.action === 'accept' || event.action === 'reject')) {
        try {
          await postRideAction(rideId, event.action);
        } catch {
          // Opening the app is still useful when the action could not be completed in the service worker.
        }
      }

      await focusOrOpenClient(targetUrl);
    })()
  );
});

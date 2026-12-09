import type { DriverSwMessage } from '@/pwa/constants';

const postMessageToRegistration = async (message: DriverSwMessage) => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const registration = await navigator.serviceWorker.ready.catch(() => null);

  registration?.active?.postMessage(message);

  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage(message);
  }
};

export const syncDriverServiceWorkerAccessToken = async (accessToken: string | null) => {
  await postMessageToRegistration({
    type: 'DRIVER_SW_SYNC_ACCESS_TOKEN',
    accessToken,
  });
};

export const clearDriverServiceWorkerQueues = async () => {
  await postMessageToRegistration({ type: 'DRIVER_SW_CLEAR_QUEUES' });
};

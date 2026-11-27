import {
  DRIVER_SW_ACCESS_TOKEN_KEY,
  DRIVER_SW_SESSION_DB_NAME,
  DRIVER_SW_SESSION_STORE_NAME,
  GPS_BUFFER_STORAGE_KEY,
  GPS_BUFFER_UPDATED_EVENT,
  LOCATION_QUEUE_NAME,
  WORKBOX_QUEUE_DB_NAME,
  WORKBOX_QUEUE_STORE_NAME,
} from '@/pwa/constants';

export type BufferedLocation = {
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  accuracyM?: number;
  timestamp: string;
};

const openDatabase = (
  name: string,
  storeName: string
): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(`Could not open IndexedDB database ${name}.`));
  });

const runReadOnlyTransaction = <T>(
  databaseName: string,
  storeName: string,
  callback: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason?: unknown) => void) => void
) =>
  openDatabase(databaseName, storeName).then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(storeName, 'readonly');
        const store = transaction.objectStore(storeName);
        callback(store, resolve, reject);
        transaction.oncomplete = () => database.close();
        transaction.onerror = () => {
          database.close();
          reject(transaction.error ?? new Error('IndexedDB readonly transaction failed.'));
        };
      })
  );

const runReadWriteTransaction = (
  databaseName: string,
  storeName: string,
  callback: (store: IDBObjectStore) => void
) =>
  openDatabase(databaseName, storeName).then(
    (database) =>
      new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        callback(store);
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error ?? new Error('IndexedDB readwrite transaction failed.'));
        };
      })
  );

const safeParseBufferedLocations = (value: string | null): BufferedLocation[] => {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (entry): entry is BufferedLocation =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as BufferedLocation).lat === 'number' &&
        typeof (entry as BufferedLocation).lng === 'number' &&
        typeof (entry as BufferedLocation).timestamp === 'string'
    );
  } catch {
    return [];
  }
};

const notifyGpsBufferUpdated = () => {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(new CustomEvent(GPS_BUFFER_UPDATED_EVENT));
};

export const readBufferedLocations = () => {
  if (typeof window === 'undefined') {
    return [];
  }

  return safeParseBufferedLocations(window.localStorage.getItem(GPS_BUFFER_STORAGE_KEY));
};

export const writeBufferedLocations = (locations: BufferedLocation[]) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(GPS_BUFFER_STORAGE_KEY, JSON.stringify(locations));
  notifyGpsBufferUpdated();
};

export const appendBufferedLocation = (location: BufferedLocation) => {
  const currentBuffer = readBufferedLocations();
  const nextBuffer = [...currentBuffer, location];

  writeBufferedLocations(nextBuffer);
  return nextBuffer;
};

export const clearBufferedLocations = () => {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(GPS_BUFFER_STORAGE_KEY);
  notifyGpsBufferUpdated();
};

export const countPendingLocationEntries = async () => {
  if (typeof indexedDB === 'undefined') {
    return readBufferedLocations().length;
  }

  const bufferedLocationCount = readBufferedLocations().length;

  try {
    const queuedRequestCount = await runReadOnlyTransaction<number>(
      WORKBOX_QUEUE_DB_NAME,
      WORKBOX_QUEUE_STORE_NAME,
      (store, resolve, reject) => {
        let count = 0;
        const request = store.openCursor();

        request.onsuccess = () => {
          const cursor = request.result;

          if (!cursor) {
            resolve(count);
            return;
          }

          const value = cursor.value as { queueName?: string };

          if (value.queueName === LOCATION_QUEUE_NAME) {
            count += 1;
          }

          cursor.continue();
        };
        request.onerror = () => reject(request.error ?? new Error('Could not inspect Workbox queue state.'));
      }
    );

    return bufferedLocationCount + queuedRequestCount;
  } catch {
    return bufferedLocationCount;
  }
};

export const saveServiceWorkerAccessToken = async (accessToken: string | null) => {
  if (typeof indexedDB === 'undefined') {
    return;
  }

  await runReadWriteTransaction(DRIVER_SW_SESSION_DB_NAME, DRIVER_SW_SESSION_STORE_NAME, (store) => {
    store.put(accessToken, DRIVER_SW_ACCESS_TOKEN_KEY);
  });
};

export const readServiceWorkerAccessToken = async () => {
  if (typeof indexedDB === 'undefined') {
    return null;
  }

  try {
    return await runReadOnlyTransaction<string | null>(
      DRIVER_SW_SESSION_DB_NAME,
      DRIVER_SW_SESSION_STORE_NAME,
      (store, resolve, reject) => {
        const request = store.get(DRIVER_SW_ACCESS_TOKEN_KEY);
        request.onsuccess = () => resolve((request.result as string | null | undefined) ?? null);
        request.onerror = () => reject(request.error ?? new Error('Could not read service worker access token.'));
      }
    );
  } catch {
    return null;
  }
};

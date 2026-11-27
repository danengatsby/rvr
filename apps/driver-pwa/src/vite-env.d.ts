/// <reference types="vite-plugin-pwa/client" />
/// <reference types="vite/client" />

interface SyncManager {
  register(tag: string): Promise<void>;
}

interface ServiceWorkerRegistration {
  sync?: SyncManager;
}

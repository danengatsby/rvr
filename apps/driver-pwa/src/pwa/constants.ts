export const GPS_BUFFER_STORAGE_KEY = 'gps_offline_buffer';
export const GPS_BUFFER_UPDATED_EVENT = 'driver:gps-buffer-updated';
export const LOCATION_QUEUE_NAME = 'location-queue';
export const STATUS_QUEUE_NAME = 'status-queue';
export const WORKBOX_QUEUE_DB_NAME = 'workbox-background-sync';
export const WORKBOX_QUEUE_STORE_NAME = 'requests';
export const DRIVER_SW_SESSION_DB_NAME = 'driver-pwa-sw';
export const DRIVER_SW_SESSION_STORE_NAME = 'kv';
export const DRIVER_SW_ACCESS_TOKEN_KEY = 'access_token';

export type DriverSwMessage =
  | {
      type: 'DRIVER_SW_SYNC_ACCESS_TOKEN';
      accessToken: string | null;
    }
  | {
      type: 'DRIVER_SW_REPLAY_QUEUES';
    }
  | {
      type: 'DRIVER_SW_CLEAR_QUEUES';
    }
  | {
      type: 'DRIVER_SW_SYNC_FAILED';
      message: string;
    };

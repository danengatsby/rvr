import { useCallback, useEffect, useRef, useState } from 'react';
import { apiService } from '@/services/api';
import {
  appendBufferedLocation,
  clearBufferedLocations,
  readBufferedLocations,
  type BufferedLocation,
  writeBufferedLocations,
} from '@/pwa/storage';

type UseGPSBufferOptions = {
  enabled: boolean;
  isOnline: boolean;
  wasOffline: boolean;
  publishIntervalMs?: number;
};

const DEFAULT_PUBLISH_INTERVAL_MS = 5000;

const toBufferedLocation = (position: GeolocationPosition): BufferedLocation => ({
  lat: position.coords.latitude,
  lng: position.coords.longitude,
  heading: typeof position.coords.heading === 'number' ? position.coords.heading : undefined,
  speedKmh:
    typeof position.coords.speed === 'number' && Number.isFinite(position.coords.speed)
      ? Math.round(position.coords.speed * 3.6)
      : undefined,
  accuracyM: Math.round(position.coords.accuracy),
  timestamp: new Date(position.timestamp).toISOString(),
});

export const useGPSBuffer = ({
  enabled,
  isOnline,
  wasOffline,
  publishIntervalMs = DEFAULT_PUBLISH_INTERVAL_MS,
}: UseGPSBufferOptions) => {
  const [bufferedCount, setBufferedCount] = useState(() => readBufferedLocations().length);
  const lastPublishedAtRef = useRef(0);

  const syncBufferedCount = useCallback(() => {
    setBufferedCount(readBufferedLocations().length);
  }, []);

  const flushBuffer = useCallback(async () => {
    const bufferedLocations = readBufferedLocations();

    if (bufferedLocations.length === 0) {
      syncBufferedCount();
      return { processedCount: 0 };
    }

    try {
      const response = await apiService.sendDriverLocationBatch(bufferedLocations);
      clearBufferedLocations();
      syncBufferedCount();

      return response;
    } catch (error) {
      writeBufferedLocations(bufferedLocations);
      syncBufferedCount();
      throw error;
    }
  }, [syncBufferedCount]);

  useEffect(() => {
    syncBufferedCount();
  }, [syncBufferedCount]);

  useEffect(() => {
    if (!enabled || !isOnline || !wasOffline) {
      return;
    }

    void flushBuffer().catch(() => {
      // Keep the buffer intact; the connection banner will continue to show pending locations.
    });
  }, [enabled, flushBuffer, isOnline, wasOffline]);

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();

        if (now - lastPublishedAtRef.current < publishIntervalMs) {
          return;
        }

        lastPublishedAtRef.current = now;
        const location = toBufferedLocation(position);

        if (!isOnline) {
          appendBufferedLocation(location);
          syncBufferedCount();
          return;
        }

        void apiService.sendDriverLocation(location).catch(() => {
          appendBufferedLocation(location);
          syncBufferedCount();
        });
      },
      () => {
        // Geolocation failures continue to be surfaced by the realtime hook.
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled, isOnline, publishIntervalMs, syncBufferedCount]);

  return {
    bufferedCount,
    flushBuffer,
  };
};

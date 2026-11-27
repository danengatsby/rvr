import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendBufferedLocation,
  clearBufferedLocations,
  countPendingLocationEntries,
  readBufferedLocations,
} from '@/pwa/storage';
import { GPS_BUFFER_STORAGE_KEY, GPS_BUFFER_UPDATED_EVENT } from '@/pwa/constants';

describe('driver PWA storage helpers', () => {
  const sampleLocation = {
    lat: 44.4325,
    lng: 26.1039,
    heading: 180,
    speedKmh: 32,
    accuracyM: 6,
    timestamp: '2026-03-26T08:30:00.000Z',
  };

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('indexedDB', undefined);
  });

  it('buffers offline GPS points in localStorage and emits the buffer update event', () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    const nextBuffer = appendBufferedLocation(sampleLocation);

    expect(nextBuffer).toEqual([sampleLocation]);
    expect(readBufferedLocations()).toEqual([sampleLocation]);
    expect(localStorage.getItem(GPS_BUFFER_STORAGE_KEY)).toBe(JSON.stringify([sampleLocation]));
    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ type: GPS_BUFFER_UPDATED_EVENT }));
  });

  it('counts buffered locations without IndexedDB and clears malformed payloads safely', async () => {
    localStorage.setItem(
      GPS_BUFFER_STORAGE_KEY,
      JSON.stringify([
        sampleLocation,
        {
          ...sampleLocation,
          lat: 44.433,
          timestamp: '2026-03-26T08:31:00.000Z',
        },
      ])
    );

    await expect(countPendingLocationEntries()).resolves.toBe(2);

    localStorage.setItem(GPS_BUFFER_STORAGE_KEY, '{malformed-json');

    expect(readBufferedLocations()).toEqual([]);
    await expect(countPendingLocationEntries()).resolves.toBe(0);

    clearBufferedLocations();
    expect(localStorage.getItem(GPS_BUFFER_STORAGE_KEY)).toBeNull();
  });
});

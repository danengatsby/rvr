import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
});

import { placesService } from '@/services/places.service';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const jsonResponse = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe('placesService', () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  it('maps autocomplete predictions to suggestions, biased to Romania', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        suggestions: [
          {
            placePrediction: {
              placeId: 'ChIJairport000001',
              text: { text: 'Aeroportul Internațional Iași, Iași, România' },
              structuredFormat: { mainText: { text: 'Aeroportul Internațional Iași' }, secondaryText: { text: 'Iași, România' } },
            },
          },
          { queryPrediction: { text: { text: 'aeroport' } } },
        ],
      })
    );

    const suggestions = await placesService.autocomplete('aeroport', '11111111-1111-4111-8111-111111111111');

    expect(suggestions).toEqual([
      { placeId: 'ChIJairport000001', mainText: 'Aeroportul Internațional Iași', secondaryText: 'Iași, România' },
    ]);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toMatchObject({
      input: 'aeroport',
      sessionToken: '11111111-1111-4111-8111-111111111111',
      languageCode: 'ro',
      includedRegionCodes: ['ro'],
    });
    expect(init.headers['X-Goog-Api-Key']).toBe('test-key');
  });

  it('adds the place name when the formatted address leaves it out', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        formattedAddress: 'Strada Moara de Vânt 34, Iași 700376',
        displayName: { text: 'Aeroportul Internațional Iași' },
        location: { latitude: 47.1785, longitude: 27.6206 },
      })
    );

    await expect(placesService.getPlace('ChIJairport000001')).resolves.toEqual({
      placeId: 'ChIJairport000001',
      address: 'Aeroportul Internațional Iași, Strada Moara de Vânt 34, Iași 700376',
      lat: 47.1785,
      lng: 27.6206,
    });
  });

  it('rejects malformed place ids without calling Google', async () => {
    await expect(placesService.getPlace('../etc')).rejects.toMatchObject({ code: 'PLACE_ID_INVALID' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports the provider as unavailable when Google errors', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { message: 'API key not valid' } }, 403));

    await expect(placesService.autocomplete('piata unirii')).rejects.toMatchObject({ code: 'MAPS_PROVIDER_UNAVAILABLE' });
  });

  it('keeps the GPS position when reverse geocoding', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 'OK', results: [{ formatted_address: 'Piața Unirii 3, Iași' }] }));

    await expect(placesService.reverseGeocode(47.1653, 27.5806)).resolves.toEqual({
      address: 'Piața Unirii 3, Iași',
      lat: 47.1653,
      lng: 27.5806,
    });
  });
});

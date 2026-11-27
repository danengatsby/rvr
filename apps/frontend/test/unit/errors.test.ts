import type { AxiosError } from 'axios';
import { describe, expect, it } from 'vitest';
import { getErrorMessage } from '@/utils/errors';

type ErrorPayload = {
  message?: string;
  code?: string;
};

const createAxiosError = (overrides: Partial<AxiosError<ErrorPayload>> = {}) =>
  ({
    name: 'AxiosError',
    message: 'Request failed',
    isAxiosError: true,
    toJSON: () => ({}),
    config: {},
    ...overrides,
  }) as AxiosError<ErrorPayload>;

describe('getErrorMessage', () => {
  it('returns the API message when available', () => {
    const error = createAxiosError({
      response: {
        data: {
          message: 'Token expirat.',
          code: 'AUTH_EXPIRED',
        },
      } as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error)).toBe('Token expirat.');
  });

  it('falls back to the API code when the message is missing', () => {
    const error = createAxiosError({
      response: {
        data: {
          code: 'AUTH_EXPIRED',
        },
      } as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error)).toBe('AUTH_EXPIRED');
  });

  it('uses the axios error message when no response payload exists', () => {
    const error = createAxiosError({
      message: 'Network Error',
      response: undefined,
    });

    expect(getErrorMessage(error)).toBe('Network Error');
  });

  it('returns the standard error message for native errors', () => {
    expect(getErrorMessage(new Error('Falha local.'))).toBe('Falha local.');
  });

  it('returns the provided fallback for unknown values', () => {
    expect(getErrorMessage(null, 'Fallback custom.')).toBe('Fallback custom.');
  });
});

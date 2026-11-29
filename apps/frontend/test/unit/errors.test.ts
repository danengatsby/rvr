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

  it('uses the caller fallback instead of showing a raw API code', () => {
    const error = createAxiosError({
      response: {
        status: 401,
        data: {
          code: 'AUTH_EXPIRED',
        },
      } as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error, 'Autentificarea a eșuat.')).toBe('Autentificarea a eșuat.');
  });

  it('translates known English API errors by code', () => {
    const error = createAxiosError({
      response: {
        status: 401,
        data: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid credentials',
        },
      } as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error)).toBe('Email sau parolă incorectă.');
  });

  it('translates tenant lookup failures', () => {
    const error = createAxiosError({
      response: {
        status: 404,
        data: {
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        },
      } as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error)).toContain('Organizația nu există');
  });

  it('shows the first field issue for validation failures', () => {
    const error = createAxiosError({
      response: {
        status: 400,
        data: {
          message: 'Payload validation failed',
          issues: {
            formErrors: [],
            fieldErrors: {
              pickupAddress: ['Adresa de ridicare este obligatorie.'],
            },
          },
        },
      } as unknown as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error)).toBe('Adresa de ridicare este obligatorie.');
  });

  it('replaces generic server errors with a Romanian message', () => {
    const error = createAxiosError({
      response: {
        status: 500,
        data: {
          message: 'Internal server error',
        },
      } as AxiosError<ErrorPayload>['response'],
    });

    expect(getErrorMessage(error)).toBe('A apărut o eroare pe server. Încearcă din nou în câteva momente.');
  });

  it('explains connection problems when no response arrives', () => {
    const error = createAxiosError({
      message: 'Network Error',
      response: undefined,
    });

    expect(getErrorMessage(error)).toContain('Nu ne putem conecta la server');
  });

  it('returns the standard error message for native errors', () => {
    expect(getErrorMessage(new Error('Falha local.'))).toBe('Falha local.');
  });

  it('returns the provided fallback for unknown values', () => {
    expect(getErrorMessage(null, 'Fallback custom.')).toBe('Fallback custom.');
  });
});

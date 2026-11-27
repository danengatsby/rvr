import { getErrorMessage } from '@/utils/errors';
import type { CreateVehicleRequest, UpdateDriverRequest, UpdateVehicleRequest } from '@taxi/shared';

export type PaginationParams = {
  page?: number;
  pageSize?: number;
};

export const normalizeCollection = <T>(payload: T[] | { items: T[] }) => {
  if (Array.isArray(payload)) {
    return payload;
  }

  return payload.items;
};

export const buildPaginationConfig = (params?: PaginationParams) =>
  params && (params.page !== undefined || params.pageSize !== undefined) ? { params } : undefined;

export const buildQueryConfig = (params?: Record<string, unknown>) => {
  if (!params) {
    return undefined;
  }

  const filteredParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

  return Object.keys(filteredParams).length ? { params: filteredParams } : undefined;
};

export const toUserFacingError = (error: unknown, fallback: string) => new Error(getErrorMessage(error, fallback));

const normalizeOptionalString = (value?: string) => {
  const trimmedValue = value?.trim();
  return trimmedValue ? trimmedValue : undefined;
};

export const normalizeVehiclePayload = (payload: CreateVehicleRequest | UpdateVehicleRequest) => ({
  ...payload,
  color: normalizeOptionalString(payload.color),
  revizieExpiry: normalizeOptionalString(payload.revizieExpiry),
  rovinietaExpiry: normalizeOptionalString(payload.rovinietaExpiry),
});

export const normalizeDriverPayload = (payload: UpdateDriverRequest) => ({
  ...payload,
  cnp: normalizeOptionalString(payload.cnp),
  address: normalizeOptionalString(payload.address),
  hiredAt: normalizeOptionalString(payload.hiredAt),
});

import type { RideCreateSchema } from '@taxi/shared';

export type CreateRideCommand = RideCreateSchema & {
  dispatcherId?: string;
  clientId?: string;
  corporateAccountId?: string;
  paymentMethod?: 'CASH' | 'CARD' | 'VOUCHER' | 'CORPORATE_ACCOUNT';
};

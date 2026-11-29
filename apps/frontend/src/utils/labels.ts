import type { DriverStatus, PaymentMethod, RideStatus, SubscriptionStatus, VehicleCategory, VehicleStatus } from '@taxi/shared';

/** Romanian labels for the enum values the API returns, so lists never show raw codes. */
export const rideStatusLabel: Record<RideStatus, string> = {
  PENDING: 'În așteptare',
  ASSIGNED: 'Alocată',
  DRIVER_ON_WAY: 'Șofer în drum',
  IN_PROGRESS: 'În cursă',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
};

export const driverStatusLabel: Record<DriverStatus, string> = {
  DISPONIBIL: 'Disponibil',
  PENDING_RESPONSE: 'Așteaptă răspuns',
  DRIVER_ON_WAY: 'În drum',
  IN_CURSA: 'În cursă',
  OFFLINE: 'Offline',
  SUSPENDAT: 'Suspendat',
};

export const vehicleStatusLabel: Record<VehicleStatus, string> = {
  ACTIV: 'Activ',
  IN_REVIZIE: 'În revizie',
  AVARIAT: 'Avariat',
  RETRAS: 'Retras',
};

export const vehicleCategoryLabel: Record<VehicleCategory, string> = {
  SEDAN: 'Sedan',
  SUV: 'SUV',
  VAN: 'Van / 7 locuri',
  PREMIUM: 'Premium',
  ELECTRIC: 'Electric',
};

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  VOUCHER: 'Voucher',
  CORPORATE_ACCOUNT: 'Cont firmă',
};

export const subscriptionStatusLabel: Record<SubscriptionStatus, string> = {
  TRIAL: 'Perioadă de probă',
  ACTIVE: 'Activ',
  PAST_DUE: 'Plată restantă',
  CANCELLED: 'Anulat',
};

/** Falls back to the raw value for codes added on the server after this build. */
export const labelFor = <T extends string>(labels: Record<T, string>, value: string) =>
  (labels as Record<string, string>)[value] ?? value;

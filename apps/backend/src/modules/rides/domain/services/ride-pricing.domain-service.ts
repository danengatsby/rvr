import { DomainValidationError } from '@/modules/rides/domain/errors/domain.error';
import { Money } from '@/modules/rides/domain/value-objects/money.vo';
import { err, type Result } from '@/modules/rides/domain/result';
import type { TariffZoneRecord } from '@/types/models.types';

export const calculateRideMoney = (
  zone: TariffZoneRecord | null,
  distanceKm: number,
  durationMin: number,
  rideDate = new Date()
): Result<Money, DomainValidationError> => {
  if (!zone) {
    return err(new DomainValidationError('No active tariff zone configured', 'TARIFF_ZONE_NOT_CONFIGURED'));
  }

  const hour = rideDate.getHours();
  const isWeekend = [0, 6].includes(rideDate.getDay());
  const isNight = hour >= 22 || hour < 6;

  let multiplier = 1;

  if (isNight) {
    multiplier *= zone.nightMultiplier;
  }

  if (isWeekend) {
    multiplier *= zone.weekendMultiplier;
  }

  return Money.create((zone.baseFare + distanceKm * zone.pricePerKm + durationMin * zone.pricePerMin) * multiplier);
};

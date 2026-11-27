import type { TariffZoneRecord } from '@/types/models.types';

export const pricingService = {
  calculateFare(zone: TariffZoneRecord, distanceKm: number, durationMin = 0, rideDate = new Date()) {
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

    return Number(((zone.baseFare + distanceKm * zone.pricePerKm + durationMin * zone.pricePerMin) * multiplier).toFixed(2));
  },
};

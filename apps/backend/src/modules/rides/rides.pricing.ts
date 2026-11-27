import { tariffZonesRepository } from '@/repositories/tariff-zones.repository';
import { pricingService } from '@/services/pricing.service';

export const calculateRidePrice = async (distanceKm: number, tariffZoneId?: string) => {
  const zone = (await tariffZonesRepository.findById(tariffZoneId)) ?? (await tariffZonesRepository.findDefault());

  if (!zone) {
    throw new Error('No active tariff zone configured');
  }

  return pricingService.calculateFare(zone, distanceKm);
};

import type { PricingQuotePort } from '@/modules/rides/domain/ports';
import { pricingEngineService } from '@/services/pricing-engine.service';

export const pricingQuoteServiceAdapter: PricingQuotePort = {
  quote: (input) => pricingEngineService.quote(input),
  markPromoCodeUsed: (promoCodeId) => pricingEngineService.markPromoCodeUsed(promoCodeId),
};

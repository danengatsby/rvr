import { prisma } from '@/config/database';
import { DomainValidationError } from '@/modules/rides/domain/errors/domain.error';
import { err, ok, type Result } from '@/modules/rides/domain/result';
import type { RidePricingQuote } from '@/modules/rides/domain/ports';
import type { TariffZoneRecord } from '@/types/models.types';

type PricingRuleConditions = {
  daysOfWeek?: number[];
  zoneIds?: string[];
  minDistanceKm?: number;
  maxDistanceKm?: number;
  hours?: Array<{ start: number; end: number }>;
  startHour?: number;
  endHour?: number;
};

const roundCurrency = (value: number) => Number(value.toFixed(2));

const toConditions = (value: unknown): PricingRuleConditions => {
  if (!value || typeof value !== 'object') {
    return {};
  }

  return value as PricingRuleConditions;
};

const normalizeHourWindows = (conditions: PricingRuleConditions) => {
  if (Array.isArray(conditions.hours) && conditions.hours.length > 0) {
    return conditions.hours
      .filter((entry) => Number.isFinite(entry.start) && Number.isFinite(entry.end))
      .map((entry) => ({
        start: Math.max(0, Math.min(23, Math.floor(entry.start))),
        end: Math.max(0, Math.min(23, Math.floor(entry.end))),
      }));
  }

  if (Number.isFinite(conditions.startHour) && Number.isFinite(conditions.endHour)) {
    return [
      {
        start: Math.max(0, Math.min(23, Math.floor(conditions.startHour!))),
        end: Math.max(0, Math.min(23, Math.floor(conditions.endHour!))),
      },
    ];
  }

  return [];
};

const matchesHourWindow = (hour: number, start: number, end: number) => {
  if (start === end) {
    return true;
  }

  if (start < end) {
    return hour >= start && hour < end;
  }

  return hour >= start || hour < end;
};

const matchesRuleConditions = (
  zone: TariffZoneRecord | null,
  distanceKm: number,
  rideDate: Date,
  conditions: PricingRuleConditions
) => {
  if (Array.isArray(conditions.daysOfWeek) && conditions.daysOfWeek.length > 0) {
    if (!conditions.daysOfWeek.includes(rideDate.getDay())) {
      return false;
    }
  }

  if (Array.isArray(conditions.zoneIds) && conditions.zoneIds.length > 0) {
    if (!zone?.id || !conditions.zoneIds.includes(zone.id)) {
      return false;
    }
  }

  if (typeof conditions.minDistanceKm === 'number' && distanceKm < conditions.minDistanceKm) {
    return false;
  }

  if (typeof conditions.maxDistanceKm === 'number' && distanceKm > conditions.maxDistanceKm) {
    return false;
  }

  const hourWindows = normalizeHourWindows(conditions);

  if (hourWindows.length > 0 && !hourWindows.some((window) => matchesHourWindow(rideDate.getHours(), window.start, window.end))) {
    return false;
  }

  return true;
};

export const pricingEngineService = {
  async quote(input: {
    zone: TariffZoneRecord | null;
    distanceKm: number;
    durationMin: number;
    rideDate?: Date;
    promoCode?: string;
  }): Promise<Result<RidePricingQuote, DomainValidationError>> {
    const { zone, distanceKm, durationMin } = input;
    const rideDate = input.rideDate ?? new Date();

    if (!zone) {
      return err(new DomainValidationError('No active tariff zone configured'));
    }

    const matchingRules = (
      await prisma.pricingRule.findMany({
        where: {
          isActive: true,
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      })
    ).filter((rule) => matchesRuleConditions(zone, distanceKm, rideDate, toConditions(rule.conditions)));

    let priceBeforeDiscount = zone.baseFare + distanceKm * zone.pricePerKm + durationMin * zone.pricePerMin;
    const appliedRules: RidePricingQuote['pricingRuleSnapshot'] = [];

    for (const rule of matchingRules) {
      if (rule.type === 'FLAT_RATE' && rule.flatRate !== null) {
        priceBeforeDiscount = Number(rule.flatRate);
      } else {
        priceBeforeDiscount *= Number(rule.multiplier);
      }

      appliedRules.push({
        id: rule.id,
        name: rule.name,
        type: rule.type,
        multiplier: Number(rule.multiplier),
        flatRate: rule.flatRate === null ? undefined : Number(rule.flatRate),
      });
    }

    let promoDiscount = 0;
    let promoCodeId: string | undefined;

    const normalizedPromoCode = input.promoCode?.trim().toUpperCase();

    if (normalizedPromoCode) {
      const promoCode = await prisma.promoCode.findFirst({
        where: {
          code: normalizedPromoCode,
          isActive: true,
          validFrom: {
            lte: rideDate,
          },
          OR: [
            { validUntil: null },
            {
              validUntil: {
                gte: rideDate,
              },
            },
          ],
        },
      });

      if (!promoCode) {
        return err(new DomainValidationError('Codul promoțional nu este valid pentru organizația curentă.'));
      }

      if (promoCode.maxUses !== null && promoCode.usedCount >= promoCode.maxUses) {
        return err(new DomainValidationError('Codul promoțional a atins limita maximă de utilizări.'));
      }

      if (promoCode.minRideValue !== null && roundCurrency(priceBeforeDiscount) < Number(promoCode.minRideValue)) {
        return err(new DomainValidationError('Cursa nu atinge valoarea minimă pentru acest cod promoțional.'));
      }

      promoDiscount =
        promoCode.discountType === 'PERCENTAGE'
          ? roundCurrency((priceBeforeDiscount * Number(promoCode.discountValue)) / 100)
          : roundCurrency(Number(promoCode.discountValue));
      promoDiscount = Math.min(roundCurrency(priceBeforeDiscount), promoDiscount);
      promoCodeId = promoCode.id;
    }

    priceBeforeDiscount = roundCurrency(priceBeforeDiscount);

    return ok({
      amount: roundCurrency(Math.max(0, priceBeforeDiscount - promoDiscount)),
      priceBeforeDiscount,
      promoDiscount: roundCurrency(promoDiscount),
      promoCodeId,
      pricingRuleSnapshot: appliedRules,
    });
  },

  async markPromoCodeUsed(promoCodeId?: string) {
    if (!promoCodeId) {
      return;
    }

    await prisma.promoCode.update({
      where: { id: promoCodeId },
      data: {
        usedCount: {
          increment: 1,
        },
      },
    });
  },
};

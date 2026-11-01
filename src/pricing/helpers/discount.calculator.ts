import { DiscountType } from '@/generated/prisma/enums';
import { AppliedDiscount } from '../interfaces/price-breakdown.interface';
import { differenceInCalendarDays, startOfDay } from 'date-fns';

export interface DiscountRuleData {
  id: string;
  name: string;
  type: DiscountType;
  discountPercent: number;
  thresholdValue: number;
}

/**
 * Розраховує всі застосовні автоматичні знижки для бронювання
 */
export function calculateDiscounts(
  discountRules: DiscountRuleData[],
  nightsCount: number,
  checkInDate: Date,
  subtotal: number,
): { appliedDiscounts: AppliedDiscount[]; totalDiscountAmount: number } {
  const today = startOfDay(new Date());
  const daysUntilCheckIn = differenceInCalendarDays(checkInDate, today);
  const appliedDiscounts: AppliedDiscount[] = [];

  for (const rule of discountRules) {
    let isApplicable = false;

    switch (rule.type) {
      case DiscountType.LENGTH_OF_STAY:
        isApplicable = nightsCount >= rule.thresholdValue;
        break;
      case DiscountType.EARLY_BIRD:
        isApplicable = daysUntilCheckIn >= rule.thresholdValue;
        break;
      case DiscountType.LAST_MINUTE:
        isApplicable = daysUntilCheckIn <= rule.thresholdValue && daysUntilCheckIn >= 0;
        break;
    }

    if (isApplicable) {
      const discountAmount = Number(((subtotal * rule.discountPercent) / 100).toFixed(2));
      appliedDiscounts.push({
        id: rule.id,
        name: rule.name,
        type: rule.type,
        discountPercent: rule.discountPercent,
        amount: discountAmount,
      });
    }
  }

  const calculatedDiscount = appliedDiscounts.reduce((sum, d) => sum + d.amount, 0);
  // Захист від сумарної знижки ≥100%: максимальна сумарна знижка не може перевищувати 70% від суми
  const maxAllowedDiscount = Number((subtotal * 0.7).toFixed(2));
  const totalDiscountAmount = Math.min(Number(calculatedDiscount.toFixed(2)), maxAllowedDiscount);

  return { appliedDiscounts, totalDiscountAmount };
}

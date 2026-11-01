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
 * Розраховує всі застосовні автоматичні знижки для бронювання.
 * Знижки одного типу (наприклад, тривалість проживання від 3 ночей та від 7 ночей)
 * не складаються лінійно — застосовується найбільш вигідне правило для гостя.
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

  // Групуємо правила за типом знижки
  const rulesByType = new Map<DiscountType, DiscountRuleData[]>();
  for (const rule of discountRules) {
    const list = rulesByType.get(rule.type) || [];
    list.push(rule);
    rulesByType.set(rule.type, list);
  }

  for (const [, rules] of rulesByType.entries()) {
    const applicableRules = rules.filter((rule) => {
      switch (rule.type) {
        case DiscountType.LENGTH_OF_STAY:
          return nightsCount >= rule.thresholdValue;
        case DiscountType.EARLY_BIRD:
          return daysUntilCheckIn >= rule.thresholdValue;
        case DiscountType.LAST_MINUTE:
          return daysUntilCheckIn <= rule.thresholdValue && daysUntilCheckIn >= 0;
        default:
          return false;
      }
    });

    if (applicableRules.length > 0) {
      // Обираємо найбільш вигідну знижку даного типу (з найбільшим відсотком)
      applicableRules.sort((a, b) => b.discountPercent - a.discountPercent);
      const bestRule = applicableRules[0];

      const discountAmount = Number(((subtotal * bestRule.discountPercent) / 100).toFixed(2));
      appliedDiscounts.push({
        id: bestRule.id,
        name: bestRule.name,
        type: bestRule.type,
        discountPercent: bestRule.discountPercent,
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

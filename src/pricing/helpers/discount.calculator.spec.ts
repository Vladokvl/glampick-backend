import { calculateDiscounts, DiscountRuleData } from './discount.calculator';
import { DiscountType } from '@/generated/prisma/enums';
import { addDays } from 'date-fns';

describe('DiscountCalculator', () => {
  const rules: DiscountRuleData[] = [
    {
      id: 'rule-3-nights',
      name: 'Знижка від 3 ночей (-10%)',
      type: DiscountType.LENGTH_OF_STAY,
      discountPercent: 10,
      thresholdValue: 3,
    },
    {
      id: 'rule-7-nights',
      name: 'Знижка від 7 ночей (-20%)',
      type: DiscountType.LENGTH_OF_STAY,
      discountPercent: 20,
      thresholdValue: 7,
    },
    {
      id: 'rule-early-bird',
      name: 'Раннє бронювання (-15%)',
      type: DiscountType.EARLY_BIRD,
      discountPercent: 15,
      thresholdValue: 30,
    },
  ];

  it('should apply only the best discount among the same type (7 nights stay gets 20%, not 30%)', () => {
    const checkIn = addDays(new Date(), 5); // not early bird
    const result = calculateDiscounts(rules, 7, checkIn, 10000);

    expect(result.appliedDiscounts).toHaveLength(1);
    expect(result.appliedDiscounts[0].discountPercent).toBe(20);
    expect(result.totalDiscountAmount).toBe(2000); // 20% of 10000
  });

  it('should apply 10% for a 4-night stay', () => {
    const checkIn = addDays(new Date(), 5);
    const result = calculateDiscounts(rules, 4, checkIn, 10000);

    expect(result.appliedDiscounts).toHaveLength(1);
    expect(result.appliedDiscounts[0].discountPercent).toBe(10);
    expect(result.totalDiscountAmount).toBe(1000);
  });

  it('should combine discounts of different types (Length of stay 20% + Early bird 15%)', () => {
    const checkIn = addDays(new Date(), 35); // 35 days in advance -> qualifies for early bird
    const result = calculateDiscounts(rules, 7, checkIn, 10000);

    expect(result.appliedDiscounts).toHaveLength(2);
    // 2000 (LOS) + 1500 (Early Bird) = 3500
    expect(result.totalDiscountAmount).toBe(3500);
  });

  it('should respect the max allowed safety discount cap (70%)', () => {
    const heavyRules: DiscountRuleData[] = [
      {
        id: 'rule-huge-los',
        name: 'Huge LOS (-50%)',
        type: DiscountType.LENGTH_OF_STAY,
        discountPercent: 50,
        thresholdValue: 7,
      },
      {
        id: 'rule-huge-eb',
        name: 'Huge Early Bird (-40%)',
        type: DiscountType.EARLY_BIRD,
        discountPercent: 40,
        thresholdValue: 10,
      },
    ];

    const checkIn = addDays(new Date(), 15);
    const result = calculateDiscounts(heavyRules, 7, checkIn, 10000);

    // 50% + 40% = 90%, but max cap is 70%
    expect(result.totalDiscountAmount).toBe(7000);
  });
});

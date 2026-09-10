import { startOfDay } from 'date-fns';

export interface SeasonRateItem {
  name: string;
  startDate: Date;
  endDate: Date;
  pricePerNight: any;
  weekendPrice?: any;
}

/**
 * Визначає діючу ціну на конкретну добу з урахуванням пріоритету:
 * 1. Сезон самого житла
 * 2. Сезон шаблону тарифів
 * 3. Базовий тариф (будень / вихідний)
 */
export function resolveNightPrice(
  night: Date,
  isWeekend: boolean,
  defaultWeekdayPrice: number,
  defaultWeekendPrice: number,
  accommodationSeasons: SeasonRateItem[],
  templateSeasons: SeasonRateItem[],
): { appliedPrice: number; seasonName?: string } {
  const activeAccommodationSeason = accommodationSeasons.find(
    (s) => night >= startOfDay(s.startDate) && night <= startOfDay(s.endDate),
  );

  const activeTemplateSeason = !activeAccommodationSeason
    ? templateSeasons.find(
        (s) => night >= startOfDay(s.startDate) && night <= startOfDay(s.endDate),
      )
    : null;

  const activeSeason = activeAccommodationSeason ?? activeTemplateSeason;

  if (activeSeason) {
    const appliedPrice = isWeekend && activeSeason.weekendPrice
      ? Number(activeSeason.weekendPrice)
      : Number(activeSeason.pricePerNight);
    return { appliedPrice, seasonName: activeSeason.name };
  }

  return {
    appliedPrice: isWeekend ? defaultWeekendPrice : defaultWeekdayPrice,
  };
}

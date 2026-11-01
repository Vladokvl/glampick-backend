import {
  eachDayOfInterval,
  startOfDay,
  endOfDay,
  getDay,
  format,
  isBefore,
  addHours,
} from 'date-fns';
import {
  AccommodationCalendarDay,
  DayAvailabilityStatus,
} from '../interfaces/availability.interface';

export interface BookedInterval {
  blockStartTime: Date;
  blockEndTime: Date;
}

export interface BlackoutInterval {
  startDate: Date;
  endDate: Date;
}

export interface SeasonInfo {
  startDate: Date;
  endDate: Date;
  pricePerNight: any;
  weekendPrice?: any;
}

/**
 * Генерує поденну сітку місяця для будиночка
 */
export function buildAccommodationMonthDays(
  monthStartDate: Date,
  monthEndDate: Date,
  bookedItems: BookedInterval[],
  blackouts: BlackoutInterval[],
  defaultWeekdayPrice: number,
  defaultWeekendPrice: number,
  allSeasons: SeasonInfo[],
  minNights: number,
): AccommodationCalendarDay[] {
  const today = startOfDay(new Date());
  const daysInMonth = eachDayOfInterval({ start: monthStartDate, end: monthEndDate });
  const result: AccommodationCalendarDay[] = [];

  for (const day of daysInMonth) {
    const dayStart = startOfDay(day);
    const dayEnd = endOfDay(day);
    const dayOfWeek = getDay(day);
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;

    let status: DayAvailabilityStatus = 'AVAILABLE';
    let isAvailable = true;
    let reason: 'BOOKED' | 'BLACKOUT' | 'SHARED_ASSET_BUSY' | 'PAST' | undefined;

    // 1. Перевірка минулої дати
    if (isBefore(dayStart, today)) {
      status = 'PAST';
      isAvailable = false;
      reason = 'PAST';
    }

    // 2. Перевірка на санітарні дні / ремонт
    if (isAvailable) {
      const isBlackout = blackouts.some(
        (b) => dayStart <= startOfDay(b.endDate) && dayEnd >= startOfDay(b.startDate),
      );
      if (isBlackout) {
        status = 'BLACKOUT';
        isAvailable = false;
        reason = 'BLACKOUT';
      }
    }

    // 3. Перевірка на зайнятість бронюванням (розрахунок по ночах для коректного обороту в той же день)
    if (isAvailable) {
      // Ніч починається о 14:00 дня заїзду і триває до 11:00 наступного дня
      const nightStart = addHours(dayStart, 14);
      const nightEnd = addHours(dayStart, 24 + 11);

      const isBooked = bookedItems.some(
        (item) => item.blockStartTime < nightEnd && item.blockEndTime > nightStart,
      );

      if (isBooked) {
        status = 'OCCUPIED';
        isAvailable = false;
        reason = 'BOOKED';
      }
    }

    // 4. Розрахунок орієнтовної базової ціни на цей день
    let price: number | null = null;
    if (isAvailable) {
      const activeSeason = allSeasons.find(
        (s) => dayStart >= startOfDay(s.startDate) && dayStart <= startOfDay(s.endDate),
      );

      if (activeSeason) {
        price = isWeekend && activeSeason.weekendPrice
          ? Number(activeSeason.weekendPrice)
          : Number(activeSeason.pricePerNight);
      } else {
        price = isWeekend ? defaultWeekendPrice : defaultWeekdayPrice;
      }
    }

    result.push({
      date: format(day, 'yyyy-MM-dd'),
      dayOfWeek,
      isWeekend,
      status,
      isAvailable,
      price,
      minNights,
      reason,
    });
  }

  return result;
}

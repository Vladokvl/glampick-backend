import {
  format,
  addMinutes,
  subMinutes,
  isBefore,
  setHours,
  setMinutes,
  setSeconds,
  startOfDay,
} from 'date-fns';
import { ServiceTimeSlot } from '../interfaces/availability.interface';

export interface ServiceForSlots {
  id: string;
  durationMinutes: number;
  pricePerExtraHour?: any;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  minNoticeHours: number;
  basePrice: any;
  slotMode?: 'FIXED_SLOTS' | 'DYNAMIC_STEP' | string;
  slotStepMinutes?: number;
  fixedSlotTimes?: string[];
  location: {
    workStartHour: number;
    workEndHour: number;
  };
}

export interface BookedItemForSlots {
  serviceId?: string | null;
  accommodationId?: string | null;
  blockServicesFullCheckInDay?: boolean;
  blockStartTime: Date;
  blockEndTime: Date;
}

export interface BlackoutForSlots {
  startDate: Date;
  endDate: Date;
}

/**
 * Генерує всі слоти на обраний день із перевіркою робочих годин, буферів,
 * режиму слотів (FIXED_SLOTS vs DYNAMIC_STEP) та конфліктів SharedAsset
 */
export function generateDaySlots(
  targetDate: Date,
  service: ServiceForSlots,
  bookedItems: BookedItemForSlots[],
  blackouts: BlackoutForSlots[],
  requestedDurationMinutes?: number,
): ServiceTimeSlot[] {
  const now = new Date();
  const workStartHour = service.location.workStartHour;
  const workEndHour = service.location.workEndHour;

  const baseDurationMin = service.durationMinutes;
  const sessionDurationMin =
    requestedDurationMinutes && requestedDurationMinutes >= baseDurationMin
      ? requestedDurationMinutes
      : baseDurationMin;

  const extraHours = Math.max(0, Math.ceil((sessionDurationMin - baseDurationMin) / 60));
  const extraHourPrice = Number(service.pricePerExtraHour ?? 0);
  const slotPrice = Number(service.basePrice) + extraHours * extraHourPrice;

  const bufferBeforeMin = service.bufferBeforeMin ?? 0;
  const bufferAfterMin = service.bufferAfterMin ?? 0;

  const dayStartLimit = setSeconds(setMinutes(setHours(targetDate, workStartHour), 0), 0);
  const dayEndLimit = setSeconds(setMinutes(setHours(targetDate, workEndHour), 0), 0);

  // 1. Формуємо список кандидатів старту слотів залежно від режиму (FIXED_SLOTS vs DYNAMIC_STEP)
  const candidateStarts: Date[] = [];

  if (
    service.slotMode === 'FIXED_SLOTS' &&
    Array.isArray(service.fixedSlotTimes) &&
    service.fixedSlotTimes.length > 0
  ) {
    const sortedTimes = [...service.fixedSlotTimes].sort();
    for (const timeStr of sortedTimes) {
      const [hStr, mStr] = timeStr.split(':');
      const h = Number(hStr);
      const m = Number(mStr ?? 0);
      if (!Number.isNaN(h) && !Number.isNaN(m)) {
        const candidate = setSeconds(setMinutes(setHours(targetDate, h), m), 0);
        if (addMinutes(candidate, sessionDurationMin) <= dayEndLimit) {
          candidateStarts.push(candidate);
        }
      }
    }
  } else if (service.slotMode === 'DYNAMIC_STEP') {
    const stepMinutes =
      service.slotStepMinutes && service.slotStepMinutes >= 15
        ? service.slotStepMinutes
        : 60;
    let current = dayStartLimit;
    while (addMinutes(current, sessionDurationMin) <= dayEndLimit) {
      candidateStarts.push(current);
      current = addMinutes(current, stepMinutes);
    }
  } else {
    // Legacy / класичний режим (крок = тривалість сеансу + буфер прибирання)
    const stepMinutes = sessionDurationMin + bufferAfterMin;
    let current = dayStartLimit;
    while (addMinutes(current, sessionDurationMin) <= dayEndLimit) {
      candidateStarts.push(current);
      current = addMinutes(current, stepMinutes);
    }
  }

  const slots: ServiceTimeSlot[] = [];

  for (const slotStart of candidateStarts) {
    const slotEnd = addMinutes(slotStart, sessionDurationMin);

    // Інтервал блокування слота з урахуванням прибирання після сеансу
    const blockStart = slotStart;
    const blockEnd = addMinutes(slotEnd, bufferAfterMin);

    let isAvailable = true;
    let reason: 'BOOKED' | 'SHARED_ASSET_BUSY' | 'MIN_NOTICE' | 'BLACKOUT' | 'PAST' | undefined;

    // 1. Перевірка на минулий час
    if (isBefore(slotStart, now)) {
      isAvailable = false;
      reason = 'PAST';
    }

    // 2. Перевірка завчасного попередження (minNoticeHours)
    if (isAvailable && service.minNoticeHours > 0) {
      const earliestAllowed = addMinutes(now, service.minNoticeHours * 60);
      if (isBefore(slotStart, earliestAllowed)) {
        isAvailable = false;
        reason = 'MIN_NOTICE';
      }
    }

    // 3. Перевірка на санітарні дні / ремонт
    if (isAvailable) {
      const isBlackout = blackouts.some(
        (b) => slotStart <= b.endDate && slotEnd >= b.startDate,
      );
      if (isBlackout) {
        isAvailable = false;
        reason = 'BLACKOUT';
      }
    }

    // 4. Перевірка перетину з іншими замовленнями (та спільним обладнанням SharedAsset)
    if (isAvailable) {
      const conflictItem = bookedItems.find((item) => {
        // Якщо це бронювання будиночка:
        if (item.accommodationId) {
          const effectiveAccStart =
            item.blockServicesFullCheckInDay === true
              ? startOfDay(item.blockStartTime)
              : item.blockStartTime;
          return effectiveAccStart < blockEnd && item.blockEndTime > blockStart;
        }

        // Якщо це бронювання послуги (чану/джакузі/сауни):
        // У режимі DYNAMIC_STEP враховуємо подвійний буфер між двома сеансами:
        // Перший сеанс миється до item.blockEndTime (endTime + bufferAfter),
        // а другий сеанс потребує bufferBeforeMin на набір води та нову розтопку.
        if (service.slotMode === 'DYNAMIC_STEP') {
          const candidatePrepStart = subMinutes(slotStart, bufferBeforeMin);
          const itemPrepStart = subMinutes(item.blockStartTime, bufferBeforeMin);
          return (
            candidatePrepStart < item.blockEndTime && blockEnd > itemPrepStart
          );
        }

        return item.blockStartTime < blockEnd && item.blockEndTime > blockStart;
      });

      if (conflictItem) {
        isAvailable = false;
        reason = conflictItem.serviceId === service.id ? 'BOOKED' : 'SHARED_ASSET_BUSY';
      }
    }

    slots.push({
      slotId: `slot-${format(slotStart, 'yyyyMMdd-HHmm')}`,
      startTime: slotStart.toISOString(),
      endTime: slotEnd.toISOString(),
      timeFormatted: `${format(slotStart, 'HH:mm')} - ${format(slotEnd, 'HH:mm')}`,
      durationMinutes: sessionDurationMin,
      isAvailable,
      reason,
      price: slotPrice,
    });
  }

  return slots;
}

import {
  format,
  addMinutes,
  isBefore,
  setHours,
  setMinutes,
  setSeconds,
} from 'date-fns';
import { ServiceTimeSlot } from '../interfaces/availability.interface';

export interface ServiceForSlots {
  id: string;
  durationMinutes: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  minNoticeHours: number;
  basePrice: any;
  location: {
    workStartHour: number;
    workEndHour: number;
  };
}

export interface BookedItemForSlots {
  serviceId?: string | null;
  blockStartTime: Date;
  blockEndTime: Date;
}

export interface BlackoutForSlots {
  startDate: Date;
  endDate: Date;
}

/**
 * Генерує всі слоти на обраний день із перевіркою робочих годин, буферів та конфліктів
 */
export function generateDaySlots(
  targetDate: Date,
  service: ServiceForSlots,
  bookedItems: BookedItemForSlots[],
  blackouts: BlackoutForSlots[],
): ServiceTimeSlot[] {
  const now = new Date();
  const workStartHour = service.location.workStartHour;
  const workEndHour = service.location.workEndHour;

  const sessionDurationMin = service.durationMinutes;
  const bufferBeforeMin = service.bufferBeforeMin;
  const bufferAfterMin = service.bufferAfterMin;

  const slots: ServiceTimeSlot[] = [];

  // Крок між слотами = тривалість сеансу + буфер на прибирання
  const slotStepMinutes = sessionDurationMin + bufferAfterMin;
  let currentSlotStart = setSeconds(setMinutes(setHours(targetDate, workStartHour), 0), 0);
  const dayEndLimit = setSeconds(setMinutes(setHours(targetDate, workEndHour), 0), 0);

  while (addMinutes(currentSlotStart, sessionDurationMin) <= dayEndLimit) {
    const slotStart = currentSlotStart;
    const slotEnd = addMinutes(slotStart, sessionDurationMin);

    // Інтервал технічного блокування з урахуванням буферів
    const blockStart = addMinutes(slotStart, -bufferBeforeMin);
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
      const conflictItem = bookedItems.find(
        (item) => item.blockStartTime < blockEnd && item.blockEndTime > blockStart,
      );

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
      price: Number(service.basePrice),
    });

    currentSlotStart = addMinutes(currentSlotStart, slotStepMinutes);
  }

  return slots;
}

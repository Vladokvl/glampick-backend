import { AccommodationPriceCalculationResult } from '@/pricing/interfaces/price-breakdown.interface';

export type DayAvailabilityStatus = 'AVAILABLE' | 'OCCUPIED' | 'BLACKOUT' | 'PAST';

// 1. Елемент календаря для будиночка (1 день місяця)
export interface AccommodationCalendarDay {
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 = Нд, ..., 6 = Сб
  isWeekend: boolean;
  status: DayAvailabilityStatus;
  isAvailable: boolean;
  price: number | null; // Базова ціна за цю ніч (якщо доступно)
  minNights: number;
  reason?: 'BOOKED' | 'BLACKOUT' | 'SHARED_ASSET_BUSY' | 'PAST';
}

// 2. Елемент календаря для послуги (чан, сауна)
export interface ServiceCalendarDay {
  date: string; // YYYY-MM-DD
  dayOfWeek: number;
  isWeekend: boolean;
  isAvailable: boolean;
  availableSlotsCount: number;
  minPrice: number;
}

// 3. Точний тайм-слот послуги на обраний день
export interface ServiceTimeSlot {
  slotId: string;
  startTime: string; // ISO
  endTime: string; // ISO
  timeFormatted: string; // Напр. "14:00 - 16:00"
  durationMinutes: number;
  isAvailable: boolean;
  reason?: 'BOOKED' | 'SHARED_ASSET_BUSY' | 'MIN_NOTICE' | 'BLACKOUT' | 'PAST';
  price: number;
}

// 4. Результат пошуку вільних будиночків на діапазон дат
export interface AvailableAccommodationSearchResult {
  id: string;
  name: string;
  description: string | null;
  images: string[];
  bedrooms: number | null;
  area: number | null;
  capacityIncluded: number;
  capacityMax: number;
  minNights: number;
  checkInTime: string;
  checkOutTime: string;
  pricing: AccommodationPriceCalculationResult; // Повний розрахований чек
}

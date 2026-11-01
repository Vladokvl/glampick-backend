// Price Breakdown Interface
import { DiscountType } from '@/generated/prisma/enums';
// 1. Деталізація за кожну окрему добу (ніч)
export interface AccommodationDayBreakdown {
  date: string; // Дата у форматі "2026-10-10"
  dayOfWeek: number; // 0 = Неділя, 1 = Понеділок, ..., 5 = П'ятниця, 6 = Субота
  isWeekend: boolean; // Чи вважається ця ніч вихідною (Пт / Сб)
  basePrice: number; // Базова ціна за цю ніч
  seasonName?: string; // Назва свята/сезону, якщо діє (наприклад "Новий Рік")
  appliedPrice: number; // Фінальна ціна за ніч (з урахуванням сезону чи вихідного)
  extraGuests: number; // Скільки гостей понад базову норму
  extraGuestFee: number; // Тариф доплати за 1 додаткового гостя
  extraGuestsTotal: number; // Сумарна доплата за гостей за цю ніч
  dayTotal: number; // Разом за цю добу (appliedPrice + extraGuestsTotal)
}
// 2. Інформація про застосовану знижку
export interface AppliedDiscount {
  id: string;
  name: string;
  type: DiscountType; // LENGTH_OF_STAY, EARLY_BIRD або LAST_MINUTE
  discountPercent: number;
  amount: number; // Скільки гривень зекономив гість
}
// 3. Повний чек, який повертає наш сервіс
export interface AccommodationPriceCalculationResult {
  accommodationId: string;
  accommodationName: string;
  locationId: string;
  currency: string;
  checkIn: string;
  checkOut: string;
  nightsCount: number; // Кількість ночей
  guestCount: number; // Скільки гостей їде
  capacityIncluded: number; // Скільки гостей включено у базову вартість
  capacityMax: number; // Максимум місць
  baseNightsTotal: number; // Сума суто за ночі
  extraGuestsTotal: number; // Сума всіх доплат за людей
  subtotal: number; // Сума до знижок (ночі + гості)
  discounts: AppliedDiscount[]; // Список знижок, які спрацювали
  totalDiscountAmount: number; // Загальна сума знижки в грн
  totalPrice: number; // ФІНАЛЬНА СУМА ДО ОПЛАТИ
  allowDeposit: boolean; // Чи дозволений завдаток для цього комплексу
  depositPercent: number | null; // Розмір завдатку у % (наприклад 30)
  depositAmount: number | null; // Сума завдатку в грн (наприклад 1500)
  days: AccommodationDayBreakdown[]; // Поденний розпис кожної ночі
}

// 4. Розбивка обраної супутньої опції послуги (віники тощо)
export interface ServicePriceOptionBreakdown {
  optionId: string;
  name: string;
  price: number;
}

// 5. Повний чек розрахунку вартості послуги (чану, бані, джакузі)
export interface ServicePriceCalculationResult {
  serviceId: string;
  serviceName: string;
  category: string;
  locationId: string;
  currency: string;
  isUnlimitedTime: boolean; // Чи це безлімітний тариф на день
  bookingDate?: string;     // Обраний день (якщо безліміт або фіксація дня)
  startTime?: string;       // Початок тайм-слоту (якщо погодинно)
  durationMinutes: number;  // Фактична тривалість
  baseDurationMinutes: number;
  extraHours: number;       // Додаткові години понад норму (0 при безліміті)
  basePrice: number;        // Базова вартість сеансу
  extraHoursPrice: number;  // Доплата за додатковий час
  options: ServicePriceOptionBreakdown[]; // Вибрані опції (віники тощо)
  optionsTotal: number;     // Сума за опції
  seasonName?: string;      // Назва діючого сезону або святкового тарифу
  isFreeWithStay: boolean;  // Чи безкоштовно включено в проживання
  specialPriceApplied: boolean; // Чи застосовано спеціальну ціну для мешканців
  totalPrice: number;       // Фінальна вартість послуги
}

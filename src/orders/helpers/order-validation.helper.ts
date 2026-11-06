import { BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from '../dto/create-order.dto';
import { BookingType, PaymentType } from '../../generated/prisma/enums';
import { parseISO, isBefore, startOfDay, differenceInDays, addHours } from 'date-fns';

export interface LocationBookingPolicy {
  id: string;
  isPublished: boolean;
  allowOnlineBooking?: boolean;
  allowManualBooking: boolean;
  allowDeposit: boolean;
  depositPercent: number | null;
  maxDaysInAdvance?: number;
}

export interface AccommodationPolicy {
  id: string;
  locationId: string;
  capacityMax: number;
  minNights: number;
  isActive?: boolean;
  minNoticeHours?: number;
}

export function validateHostPolicies(
  dto: CreateOrderDto,
  location: LocationBookingPolicy,
) {
  if (!location.isPublished) {
    throw new BadRequestException('Ця локація наразі недоступна для бронювання');
  }

  // 1. Check manual and online booking policy
  if (
    dto.bookingType === BookingType.ONLINE_PAYMENT &&
    location.allowOnlineBooking === false
  ) {
    throw new BadRequestException(
      'Онлайн-оплата вимкнена для цієї локації. Будь ласка, оберіть бронювання за запитом.',
    );
  }

  if (
    dto.bookingType === BookingType.MANUAL_CONFIRMATION &&
    !location.allowManualBooking
  ) {
    throw new BadRequestException(
      'Ручне підтвердження вимкнено для цієї локації. Будь ласка, оберіть онлайн-оплату.',
    );
  }

  // 2. Check deposit payment policy
  if (
    dto.bookingType === BookingType.ONLINE_PAYMENT &&
    dto.paymentType === PaymentType.DEPOSIT &&
    !location.allowDeposit
  ) {
    throw new BadRequestException(
      'Оплата завдатком вимкнена для цієї локації. Доступна лише повна онлайн-оплата.',
    );
  }

  // 3. Check max advance booking window
  if (dto.checkInDate && location.maxDaysInAdvance && location.maxDaysInAdvance > 0) {
    const daysAhead = differenceInDays(parseISO(dto.checkInDate), startOfDay(new Date()));
    if (daysAhead > location.maxDaysInAdvance) {
      throw new BadRequestException(
        `Бронювання доступне максимум на ${location.maxDaysInAdvance} днів наперед`,
      );
    }
  }
}

export function validateAccommodationStay(
  dto: CreateOrderDto,
  accommodation: AccommodationPolicy,
) {
  if (accommodation.isActive === false) {
    throw new BadRequestException('Цей будиночок наразі недоступний для бронювання');
  }

  if (!dto.checkInDate || !dto.checkOutDate) {
    throw new BadRequestException(
      'Для бронювання житла обовʼязково вкажіть дату заїзду та виїзду',
    );
  }

  const checkIn = parseISO(dto.checkInDate);
  const checkOut = parseISO(dto.checkOutDate);
  const today = startOfDay(new Date());

  if (isBefore(checkIn, today)) {
    throw new BadRequestException('Дата заїзду не може бути в минулому');
  }

  if (accommodation.minNoticeHours && accommodation.minNoticeHours > 0) {
    const minNoticeTime = addHours(new Date(), accommodation.minNoticeHours);
    if (isBefore(checkIn, minNoticeTime)) {
      throw new BadRequestException(
        `Бронювання цього обʼєкта можливе щонайменше за ${accommodation.minNoticeHours} год до заїзду`,
      );
    }
  }

  const nights = differenceInDays(checkOut, checkIn);
  if (nights < 1) {
    throw new BadRequestException(
      'Дата виїзду повинна бути пізнішою за дату заїзду (мінімум 1 ніч)',
    );
  }

  if (nights < accommodation.minNights) {
    throw new BadRequestException(
      `Мінімальний термін бронювання для цього обʼєкта — ${accommodation.minNights} ночей`,
    );
  }

  const guests = dto.guestCount ?? 1;
  if (guests > accommodation.capacityMax) {
    throw new BadRequestException(
      `Максимальна місткість цього обʼєкта — ${accommodation.capacityMax} осіб`,
    );
  }
}

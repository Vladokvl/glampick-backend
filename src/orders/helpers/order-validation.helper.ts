import { BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from '../dto/create-order.dto';
import { BookingType, PaymentType } from '../../generated/prisma/enums';
import { parseISO, isBefore, startOfDay, differenceInDays } from 'date-fns';

export interface LocationBookingPolicy {
  id: string;
  isPublished: boolean;
  allowManualBooking: boolean;
  allowDeposit: boolean;
  depositPercent: number | null;
}

export interface AccommodationPolicy {
  id: string;
  locationId: string;
  capacityMax: number;
  minNights: number;
}

export function validateHostPolicies(
  dto: CreateOrderDto,
  location: LocationBookingPolicy,
) {
  if (!location.isPublished) {
    throw new BadRequestException('Ця локація наразі недоступна для бронювання');
  }

  // 1. Check manual booking policy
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
}

export function validateAccommodationStay(
  dto: CreateOrderDto,
  accommodation: AccommodationPolicy,
) {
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

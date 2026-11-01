import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CalculateAccommodationPriceDto } from './dto/calculate-accommodation.dto';
import { CalculateServicePriceDto } from './dto/calculate-service.dto';
import {
  AccommodationPriceCalculationResult,
  AccommodationDayBreakdown,
  ServicePriceCalculationResult,
  ServicePriceOptionBreakdown,
} from './interfaces/price-breakdown.interface';
import { resolveNightPrice } from './helpers/season.helper';
import { calculateDiscounts } from './helpers/discount.calculator';
import {
  eachDayOfInterval,
  subDays,
  format,
  getDay,
  isBefore,
  parseISO,
  startOfDay,
  addMinutes,
} from 'date-fns';

@Injectable()
export class PricingEngineService {
  /**
   * 1. Детермінований розрахунок вартості проживання в будиночку
   */
  async calculateAccommodationPrice(
    dto: CalculateAccommodationPriceDto,
  ): Promise<AccommodationPriceCalculationResult> {
    const checkInDate = startOfDay(parseISO(dto.checkIn));
    const checkOutDate = startOfDay(parseISO(dto.checkOut));

    if (!isBefore(checkInDate, checkOutDate)) {
      throw new BadRequestException('Дата заїзду (checkIn) повинна бути раніше за дату виїзду (checkOut)');
    }

    const accommodation = await prisma.accommodation.findUnique({
      where: { id: dto.accommodationId },
      include: {
        location: {
          include: {
            discounts: { where: { isActive: true } },
          },
        },
        pricingTemplate: {
          include: { seasons: true },
        },
        seasons: true,
      },
    });

    if (!accommodation) {
      throw new NotFoundException(`Будиночок із ID "${dto.accommodationId}" не знайдено`);
    }

    if (!accommodation.isActive) {
      throw new BadRequestException('Цей об’єкт наразі недоступний для бронювання');
    }

    if (dto.guestCount > accommodation.capacityMax) {
      throw new BadRequestException(
        `Кількість гостей (${dto.guestCount}) перевищує максимальну місткість об'єкта (${accommodation.capacityMax})`,
      );
    }

    const lastNightDate = subDays(checkOutDate, 1);
    const nightsInterval = eachDayOfInterval({ start: checkInDate, end: lastNightDate });
    const nightsCount = nightsInterval.length;

    if (nightsCount < accommodation.minNights) {
      throw new BadRequestException(
        `Мінімальний термін бронювання для цього об'єкта: ${accommodation.minNights} ночей (обрано ${nightsCount})`,
      );
    }

    // Джерело базових тарифів (шаблон або індивідуальні ціни)
    const template = accommodation.pricingTemplate;
    const defaultWeekdayPrice = template
      ? Number(template.pricePerNight)
      : Number(accommodation.pricePerNight ?? 0);
    const defaultWeekendPrice = template
      ? Number(template.weekendPrice ?? template.pricePerNight)
      : Number(accommodation.weekendPrice ?? accommodation.pricePerNight ?? 0);

    const capacityIncluded = template ? template.capacityIncluded : accommodation.capacityIncluded;
    const extraGuestFee = template ? Number(template.extraGuestFee) : Number(accommodation.extraGuestFee);

    const days: AccommodationDayBreakdown[] = [];
    let baseNightsTotal = 0;
    let extraGuestsTotal = 0;

    for (const night of nightsInterval) {
      const dayOfWeek = getDay(night);
      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;

      const { appliedPrice, seasonName } = resolveNightPrice(
        night,
        isWeekend,
        defaultWeekdayPrice,
        defaultWeekendPrice,
        accommodation.seasons,
        template?.seasons ?? [],
      );

      const nightExtraGuests = dto.guestCount > capacityIncluded ? dto.guestCount - capacityIncluded : 0;
      const nightExtraGuestsTotal = nightExtraGuests * extraGuestFee;
      const dayTotal = appliedPrice + nightExtraGuestsTotal;

      baseNightsTotal += appliedPrice;
      extraGuestsTotal += nightExtraGuestsTotal;

      days.push({
        date: format(night, 'yyyy-MM-dd'),
        dayOfWeek,
        isWeekend,
        basePrice: isWeekend ? defaultWeekendPrice : defaultWeekdayPrice,
        seasonName,
        appliedPrice,
        extraGuests: nightExtraGuests,
        extraGuestFee,
        extraGuestsTotal: nightExtraGuestsTotal,
        dayTotal,
      });
    }

    const subtotal = baseNightsTotal + extraGuestsTotal;

    // Розрахунок знижок
    const { appliedDiscounts, totalDiscountAmount } = calculateDiscounts(
      accommodation.location.discounts,
      nightsCount,
      checkInDate,
      subtotal,
    );

    const totalPrice = Number(Math.max(0, subtotal - totalDiscountAmount).toFixed(2));

    // Розрахунок завдатку
    const allowDeposit = accommodation.location.allowDeposit;
    const depositPercent = accommodation.location.depositPercent ?? null;
    const depositAmount = allowDeposit && depositPercent && depositPercent > 0
      ? Number(((totalPrice * depositPercent) / 100).toFixed(2))
      : null;

    return {
      accommodationId: accommodation.id,
      accommodationName: accommodation.name,
      locationId: accommodation.locationId,
      currency: accommodation.location.currency,
      checkIn: format(checkInDate, 'yyyy-MM-dd'),
      checkOut: format(checkOutDate, 'yyyy-MM-dd'),
      nightsCount,
      guestCount: dto.guestCount,
      capacityIncluded,
      capacityMax: accommodation.capacityMax,
      baseNightsTotal: Number(baseNightsTotal.toFixed(2)),
      extraGuestsTotal: Number(extraGuestsTotal.toFixed(2)),
      subtotal: Number(subtotal.toFixed(2)),
      discounts: appliedDiscounts,
      totalDiscountAmount,
      totalPrice,
      allowDeposit,
      depositPercent,
      depositAmount,
      days,
    };
  }

  /**
   * 2. Детермінований розрахунок вартості погодинної або безлімітної послуги
   */
  async calculateServicePrice(dto: CalculateServicePriceDto): Promise<ServicePriceCalculationResult> {
    const service = await prisma.service.findUnique({
      where: { id: dto.serviceId },
      include: {
        location: true,
        options: { where: { isActive: true } },
        seasons: true,
        pricingTemplate: {
          include: { seasons: true },
        },
      },
    });

    if (!service) {
      throw new NotFoundException(`Послугу з ID "${dto.serviceId}" не знайдено`);
    }

    if (!service.isActive) {
      throw new BadRequestException('Ця послуга наразі недоступна');
    }

    let isUnlimitedTime = false;
    let isFreeWithStay = false;
    let specialPriceApplied = false;
    let basePrice = Number(service.basePrice);
    const baseDurationMinutes = service.durationMinutes;

    if (!dto.accommodationId) {
      if (!service.isStandalone) {
        throw new BadRequestException('Ця послуга доступна лише для гостей, які проживають у комплексі');
      }
      if (!dto.startTime) {
        throw new BadRequestException('Для бронювання послуги необхідно вказати час початку (startTime)');
      }
    } else {
      const link = await prisma.accommodationService.findUnique({
        where: {
          accommodationId_serviceId: {
            accommodationId: dto.accommodationId,
            serviceId: dto.serviceId,
          },
        },
      });

      if (link) {
        isUnlimitedTime = link.isUnlimitedTime;
        if (link.isFreeWithStay) {
          isFreeWithStay = true;
          basePrice = 0;
        } else if (link.specialPrice !== null) {
          specialPriceApplied = true;
          basePrice = Number(link.specialPrice);
        }
      }

      this.validateStayBounds(dto, isUnlimitedTime, baseDurationMinutes);
    }

    const bookingDate = dto.bookingDate ?? (dto.startTime ? format(parseISO(dto.startTime), 'yyyy-MM-dd') : undefined);
    let seasonName: string | undefined;

    // Врахування сезонних та святкових тарифів (якщо ціна не є спецціною чи безкоштовною)
    if (bookingDate && !isFreeWithStay && !specialPriceApplied) {
      const sessionDay = parseISO(bookingDate);
      const dayOfWeek = getDay(sessionDay);
      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;

      const template = service.pricingTemplate;
      const defaultWeekdayPrice = template
        ? Number(template.pricePerNight)
        : Number(service.basePrice);
      const defaultWeekendPrice = template
        ? Number(template.weekendPrice ?? template.pricePerNight)
        : Number(service.basePrice);

      const resolved = resolveNightPrice(
        sessionDay,
        isWeekend,
        defaultWeekdayPrice,
        defaultWeekendPrice,
        (service.seasons as any) ?? [],
        (template?.seasons as any) ?? [],
      );

      if (resolved.seasonName) {
        basePrice = resolved.appliedPrice;
        seasonName = resolved.seasonName;
      }
    }

    // Розрахунок тривалості та додаткових годин
    const durationMinutes = isUnlimitedTime ? 0 : (dto.durationMinutes ?? baseDurationMinutes);
    let extraHours = 0;
    let extraHoursPrice = 0;

    if (!isUnlimitedTime && !isFreeWithStay && durationMinutes > baseDurationMinutes) {
      extraHours = Math.ceil((durationMinutes - baseDurationMinutes) / 60);
      extraHoursPrice = extraHours * Number(service.pricePerExtraHour ?? 0);
    }

    // Розрахунок платних опцій
    const { selectedOptions, optionsTotal } = this.calculateSelectedOptions(service.options, dto.optionIds);

    const totalPrice = isFreeWithStay
      ? optionsTotal
      : Number((basePrice + extraHoursPrice + optionsTotal).toFixed(2));

    return {
      serviceId: service.id,
      serviceName: service.name,
      category: service.category,
      locationId: service.locationId,
      currency: service.location.currency,
      isUnlimitedTime,
      bookingDate,
      startTime: dto.startTime,
      durationMinutes,
      baseDurationMinutes,
      extraHours,
      basePrice,
      extraHoursPrice,
      options: selectedOptions,
      optionsTotal,
      seasonName,
      isFreeWithStay,
      specialPriceApplied,
      totalPrice,
    };
  }

  private validateStayBounds(dto: CalculateServicePriceDto, isUnlimitedTime: boolean, baseDurationMinutes: number) {
    if (!dto.stayCheckIn || !dto.stayCheckOut) return;

    const checkIn = parseISO(dto.stayCheckIn);
    const checkOut = parseISO(dto.stayCheckOut);

    if (isUnlimitedTime) {
      const chosenDateStr = dto.bookingDate ?? (dto.startTime ? format(parseISO(dto.startTime), 'yyyy-MM-dd') : null);
      if (!chosenDateStr) {
        throw new BadRequestException('Для безлімітної послуги необхідно вказати обраний день проживання (bookingDate)');
      }
      const chosenDate = startOfDay(parseISO(chosenDateStr));
      if (chosenDate < startOfDay(checkIn) || chosenDate > startOfDay(checkOut)) {
        throw new BadRequestException('Обраний день надання послуги виходить за межі вашого перебування в будиночку');
      }
    } else {
      if (!dto.startTime) {
        throw new BadRequestException('Для слотової послуги необхідно вказати час початку (startTime)');
      }
      const slotStart = parseISO(dto.startTime);
      const slotEnd = addMinutes(slotStart, dto.durationMinutes ?? baseDurationMinutes);
      if (slotStart < checkIn || slotEnd > checkOut) {
        throw new BadRequestException('Час сеансу послуги повинен бути в межах вашого проживання (від Check-in до Check-out)');
      }
    }
  }

  private calculateSelectedOptions(allOptions: any[], requestedIds?: string[]) {
    const selectedOptions: ServicePriceOptionBreakdown[] = [];
    let optionsTotal = 0;

    if (requestedIds && requestedIds.length > 0) {
      const matched = allOptions.filter((opt) => requestedIds.includes(opt.id));
      for (const opt of matched) {
        const optPrice = Number(opt.price);
        optionsTotal += optPrice;
        selectedOptions.push({
          optionId: opt.id,
          name: opt.name,
          price: optPrice,
        });
      }
    }

    return { selectedOptions, optionsTotal: Number(optionsTotal.toFixed(2)) };
  }
}

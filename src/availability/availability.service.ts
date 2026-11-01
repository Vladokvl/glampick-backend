import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { PricingEngineService } from '@/pricing/pricing-engine.service';
import { MonthCalendarDto } from './dto/month-calendar.dto';
import { ServiceSlotsDto } from './dto/service-slots.dto';
import { SearchAccommodationsDto } from './dto/search-accommodations.dto';
import {
  AccommodationCalendarDay,
  ServiceCalendarDay,
  ServiceTimeSlot,
  AvailableAccommodationSearchResult,
} from './interfaces/availability.interface';
import { buildAccommodationMonthDays } from './helpers/month-calendar.helper';
import { generateDaySlots } from './helpers/slot.generator';
import { OrderStatus } from '@/generated/prisma/enums';
import {
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  format,
  getDay,
  parseISO,
  startOfDay,
  endOfDay,
  isBefore,
  differenceInCalendarDays,
} from 'date-fns';

@Injectable()
export class AvailabilityService {
  constructor(private readonly pricingEngine: PricingEngineService) {}

  /**
   * 1. Легкий місячний календар для конкретного будиночка
   */
  async getAccommodationMonthCalendar(dto: MonthCalendarDto): Promise<AccommodationCalendarDay[]> {
    if (!dto.accommodationId) {
      throw new BadRequestException('accommodationId є обовʼязковим для цього календаря');
    }

    const accommodation = await prisma.accommodation.findUnique({
      where: { id: dto.accommodationId },
      include: {
        location: true,
        pricingTemplate: {
          include: { seasons: true },
        },
        seasons: true,
      },
    });

    if (!accommodation) {
      throw new NotFoundException(`Будиночок із ID "${dto.accommodationId}" не знайдено`);
    }

    const monthStartDate = startOfMonth(new Date(dto.year, dto.month - 1, 1));
    const monthEndDate = endOfMonth(monthStartDate);

    // Замовлення, які перетинають цей місяць
    const bookedItems = await prisma.orderItem.findMany({
      where: {
        order: {
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.PENDING_CONFIRMATION, OrderStatus.PENDING_PAYMENT] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        OR: [
          { accommodationId: accommodation.id },
          ...(accommodation.sharedAssetId ? [{ sharedAssetId: accommodation.sharedAssetId }] : []),
        ],
        blockStartTime: { lte: endOfDay(monthEndDate) },
        blockEndTime: { gte: startOfDay(monthStartDate) },
      },
    });

    // Дати закриття на ремонт / санітарні дні
    const blackouts = await prisma.blackoutDate.findMany({
      where: {
        OR: [
          { accommodationId: accommodation.id },
          { locationId: accommodation.locationId, accommodationId: null, serviceId: null },
        ],
        startDate: { lte: endOfDay(monthEndDate) },
        endDate: { gte: startOfDay(monthStartDate) },
      },
    });

    const template = accommodation.pricingTemplate;
    const defaultWeekdayPrice = template
      ? Number(template.pricePerNight)
      : Number(accommodation.pricePerNight ?? 0);
    const defaultWeekendPrice = template
      ? Number(template.weekendPrice ?? template.pricePerNight)
      : Number(accommodation.weekendPrice ?? accommodation.pricePerNight ?? 0);

    const allSeasons = [...accommodation.seasons, ...(template?.seasons ?? [])];

    return buildAccommodationMonthDays(
      monthStartDate,
      monthEndDate,
      bookedItems,
      blackouts,
      defaultWeekdayPrice,
      defaultWeekendPrice,
      allSeasons,
      accommodation.minNights,
    );
  }

  /**
   * 2. Легкий місячний календар для послуги (Service)
   */
  async getServiceMonthCalendar(dto: MonthCalendarDto): Promise<ServiceCalendarDay[]> {
    if (!dto.serviceId) {
      throw new BadRequestException('serviceId є обовʼязковим для цього календаря');
    }

    const service = await prisma.service.findUnique({
      where: { id: dto.serviceId },
      include: { location: true },
    });

    if (!service) {
      throw new NotFoundException(`Послугу з ID "${dto.serviceId}" не знайдено`);
    }

    const monthStartDate = startOfMonth(new Date(dto.year, dto.month - 1, 1));
    const monthEndDate = endOfMonth(monthStartDate);
    const daysInMonth = eachDayOfInterval({ start: monthStartDate, end: monthEndDate });

    const result: ServiceCalendarDay[] = [];

    for (const day of daysInMonth) {
      const dayOfWeek = getDay(day);
      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
      const formattedDate = format(day, 'yyyy-MM-dd');

      const slots = await this.getServiceDaySlots({
        serviceId: service.id,
        date: formattedDate,
      });

      const availableSlotsCount = slots.filter((s) => s.isAvailable).length;

      result.push({
        date: formattedDate,
        dayOfWeek,
        isWeekend,
        isAvailable: availableSlotsCount > 0,
        availableSlotsCount,
        minPrice: Number(service.basePrice),
      });
    }

    return result;
  }

  /**
   * 3. Генерація погодинних слотів послуги на конкретний день
   */
  async getServiceDaySlots(dto: ServiceSlotsDto): Promise<ServiceTimeSlot[]> {
    const service = await prisma.service.findUnique({
      where: { id: dto.serviceId },
      include: { location: true },
    });

    if (!service) {
      throw new NotFoundException(`Послугу з ID "${dto.serviceId}" не знайдено`);
    }

    const targetDate = startOfDay(parseISO(dto.date));
    const now = new Date();

    const bookedItems = await prisma.orderItem.findMany({
      where: {
        order: {
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.PENDING_CONFIRMATION, OrderStatus.PENDING_PAYMENT] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        OR: [
          { serviceId: service.id },
          ...(service.sharedAssetId ? [{ sharedAssetId: service.sharedAssetId }] : []),
        ],
        blockStartTime: { lte: endOfDay(targetDate) },
        blockEndTime: { gte: startOfDay(targetDate) },
      },
      include: {
        accommodation: {
          select: { blockServicesFullCheckInDay: true },
        },
      },
    });

    const mappedBookedItems = bookedItems.map((item: any) => ({
      ...item,
      blockServicesFullCheckInDay:
        item.accommodation?.blockServicesFullCheckInDay ?? undefined,
    }));

    const blackouts = await prisma.blackoutDate.findMany({
      where: {
        OR: [
          { serviceId: service.id },
          { locationId: service.locationId, accommodationId: null, serviceId: null },
        ],
        startDate: { lte: endOfDay(targetDate) },
        endDate: { gte: startOfDay(targetDate) },
      },
    });

    return generateDaySlots(
      targetDate,
      service,
      mappedBookedItems,
      blackouts,
      dto.durationMinutes,
    );
  }

  /**
   * 4. Пошук вільних будиночків на обрані дати (Range Search)
   */
  async searchAccommodations(
    dto: SearchAccommodationsDto,
  ): Promise<AvailableAccommodationSearchResult[]> {
    const checkInDate = startOfDay(parseISO(dto.checkIn));
    const checkOutDate = startOfDay(parseISO(dto.checkOut));

    if (!isBefore(checkInDate, checkOutDate)) {
      throw new BadRequestException('Дата заїзду (checkIn) повинна бути раніше за дату виїзду (checkOut)');
    }

    const nightsCount = differenceInCalendarDays(checkOutDate, checkInDate);

    const accommodations = await prisma.accommodation.findMany({
      where: {
        locationId: dto.locationId,
        isActive: true,
        capacityMax: { gte: dto.guestCount },
        minNights: { lte: nightsCount },
      },
      include: { location: true },
    });

    const availableResults: AvailableAccommodationSearchResult[] = [];

    for (const acc of accommodations) {
      const checkInTimeStr = acc.checkInTime || '14:00';
      const checkOutTimeStr = acc.checkOutTime || '11:00';
      const effectiveCheckIn = parseISO(`${dto.checkIn}T${checkInTimeStr}:00`);
      const effectiveCheckOut = parseISO(`${dto.checkOut}T${checkOutTimeStr}:00`);

      const conflicts = await prisma.orderItem.findFirst({
        where: {
          order: {
            status: { in: [OrderStatus.CONFIRMED, OrderStatus.PENDING_CONFIRMATION, OrderStatus.PENDING_PAYMENT] },
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          OR: [
            { accommodationId: acc.id },
            ...(acc.sharedAssetId ? [{ sharedAssetId: acc.sharedAssetId }] : []),
          ],
          blockStartTime: { lt: effectiveCheckOut },
          blockEndTime: { gt: effectiveCheckIn },
        },
      });

      if (conflicts) continue;

      const blackout = await prisma.blackoutDate.findFirst({
        where: {
          OR: [
            { accommodationId: acc.id },
            { locationId: acc.locationId, accommodationId: null, serviceId: null },
          ],
          startDate: { lt: effectiveCheckOut },
          endDate: { gt: effectiveCheckIn },
        },
      });

      if (blackout) continue;

      const pricing = await this.pricingEngine.calculateAccommodationPrice({
        accommodationId: acc.id,
        checkIn: dto.checkIn,
        checkOut: dto.checkOut,
        guestCount: dto.guestCount,
      });

      availableResults.push({
        id: acc.id,
        name: acc.name,
        description: acc.description,
        images: acc.images,
        bedrooms: acc.bedrooms,
        area: acc.area,
        capacityIncluded: acc.capacityIncluded,
        capacityMax: acc.capacityMax,
        minNights: acc.minNights,
        checkInTime: acc.checkInTime,
        checkOutTime: acc.checkOutTime,
        pricing,
      });
    }

    return availableResults.sort((a, b) => a.pricing.totalPrice - b.pricing.totalPrice);
  }
}

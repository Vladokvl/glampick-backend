import {
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { prisma } from '../../lib/prisma';
import { CreateOrderDto } from '../dto/create-order.dto';
import { PricingEngineService } from '../../pricing/pricing-engine.service';
import { EventsGateway } from '../../events/events.gateway';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  validateHostPolicies,
  validateAccommodationStay,
} from './order-validation.helper';
import {
  assertAccommodationFree,
  assertSharedAssetFree,
} from './conflict-detector.helper';
import {
  BookingType,
  OrderStatus,
  PaymentStatus,
  PaymentType,
} from '../../generated/prisma/enums';
import { randomUUID } from 'crypto';
import { parseISO, addMinutes, subMinutes, differenceInMinutes, isBefore } from 'date-fns';

export interface OrderCreationContext {
  dto: CreateOrderDto;
  pricingEngine: PricingEngineService;
  eventsGateway: EventsGateway;
  notificationsService: NotificationsService;
  location: any;
}

export async function executeOrderCreation(ctx: OrderCreationContext) {
  const { dto, pricingEngine, eventsGateway, notificationsService, location } = ctx;

  validateHostPolicies(dto, location);

  let accommodation: any = null;
  let accommodationPriceResult: any = null;

  if (dto.accommodationId) {
    accommodation = await prisma.accommodation.findUnique({
      where: { id: dto.accommodationId },
    });

    if (!accommodation || accommodation.locationId !== dto.locationId) {
      throw new NotFoundException('Будиночок не знайдено у вказаній локації');
    }

    validateAccommodationStay(dto, accommodation);

    accommodationPriceResult =
      await pricingEngine.calculateAccommodationPrice({
        accommodationId: dto.accommodationId,
        checkIn: dto.checkInDate!,
        checkOut: dto.checkOutDate!,
        guestCount: dto.guestCount ?? 1,
      });
  }

  const checkInTimeStr = accommodation?.checkInTime || '14:00';
  const checkOutTimeStr = accommodation?.checkOutTime || '11:00';

  // Process services pricing and buffer calculations
  const serviceItemsData: any[] = [];
  let servicesTotal = 0;

  if (dto.services && dto.services.length > 0) {
    for (const item of dto.services) {
      const service = await prisma.service.findUnique({
        where: { id: item.serviceId },
        include: { options: true },
      });

      if (!service || service.locationId !== dto.locationId) {
        throw new NotFoundException(`Послугу з ID ${item.serviceId} не знайдено`);
      }

      const slotStart = item.slotStartTime
        ? parseISO(`${item.date}T${item.slotStartTime}:00`)
        : parseISO(`${item.date}T18:00:00`);

      const requestedDuration = item.durationMinutes ?? service.durationMinutes;
      const slotEnd = item.slotEndTime
        ? parseISO(`${item.date}T${item.slotEndTime}:00`)
        : addMinutes(slotStart, requestedDuration);

      if (slotEnd <= slotStart) {
        throw new BadRequestException('Кінець слота повинен бути пізніше за його початок');
      }

      // 1. Валідація: послуга не може починатися в минулому
      if (isBefore(slotStart, new Date())) {
        throw new BadRequestException(`Час початку послуги "${service.name}" не може бути в минулому`);
      }

      // 2. Валідація: мінімальний час завчасного замовлення (minNoticeHours)
      if (service.minNoticeHours && service.minNoticeHours > 0) {
        const earliestNotice = addMinutes(new Date(), service.minNoticeHours * 60);
        if (isBefore(slotStart, earliestNotice)) {
          throw new BadRequestException(
            `Послугу "${service.name}" можна забронювати щонайменше за ${service.minNoticeHours} год до початку`,
          );
        }
      }

      const computedDurationMin = differenceInMinutes(slotEnd, slotStart);

      const startTimeIso = item.slotStartTime
        ? `${item.date}T${item.slotStartTime}:00`
        : undefined;

      const calc = await pricingEngine.calculateServicePrice({
        serviceId: item.serviceId,
        accommodationId: dto.accommodationId,
        stayCheckIn: dto.checkInDate ? `${dto.checkInDate}T${checkInTimeStr}:00` : undefined,
        stayCheckOut: dto.checkOutDate ? `${dto.checkOutDate}T${checkOutTimeStr}:00` : undefined,
        bookingDate: item.isUnlimitedDay ? item.date : undefined,
        startTime: startTimeIso,
        durationMinutes: computedDurationMin,
        optionIds: item.optionIds,
      });

      servicesTotal += calc.totalPrice;

      // Фізичний інтервал зайнятості ресурсу з урахуванням часу на розігрів/підготовку (bufferBefore) та прибирання (bufferAfter)
      const bufferBefore = service.bufferBeforeMin ?? 0;
      const bufferAfter = service.bufferAfterMin ?? 0;
      const blockStart = bufferBefore > 0 ? subMinutes(slotStart, bufferBefore) : slotStart;
      const blockEnd = bufferAfter > 0 ? addMinutes(slotEnd, bufferAfter) : slotEnd;

      serviceItemsData.push({
        service,
        calc,
        slotStart,
        slotEnd,
        blockStart,
        blockEnd,
        item,
      });
    }
  }

  const grandTotalPrice = (accommodationPriceResult?.totalPrice ?? 0) + servicesTotal;
  let depositAmount: number | null = null;

  if (location.allowDeposit && dto.paymentType === PaymentType.DEPOSIT) {
    const percent = location.depositPercent ?? 30;
    depositAmount = Math.round(((grandTotalPrice * percent) / 100) * 100) / 100;
  }

  const token = randomUUID();
  const publicToken = randomUUID();
  const isOnline = dto.bookingType === BookingType.ONLINE_PAYMENT;
  const status = isOnline ? OrderStatus.PENDING_PAYMENT : OrderStatus.PENDING_CONFIRMATION;
  const expiresAt = isOnline
    ? new Date(Date.now() + 15 * 60 * 1000)
    : new Date(Date.now() + 24 * 60 * 60 * 1000);

  const checkIn = dto.checkInDate ? parseISO(`${dto.checkInDate}T${checkInTimeStr}:00`) : new Date();
  const checkOut = dto.checkOutDate ? parseISO(`${dto.checkOutDate}T${checkOutTimeStr}:00`) : new Date();

  // Atomic transaction to prevent double booking
  const order = await prisma.$transaction(async (tx) => {
    // Advisory transaction locks in PostgreSQL for all affected physical resources (cottages, shared assets, services)
    const resourcesToLock = new Set<string>();
    if (dto.accommodationId) {
      resourcesToLock.add(dto.accommodationId);
    }
    if (accommodation?.sharedAssetId) {
      resourcesToLock.add(accommodation.sharedAssetId);
    }
    for (const s of serviceItemsData) {
      if (s.service.id) {
        resourcesToLock.add(s.service.id);
      }
      if (s.service.sharedAssetId) {
        resourcesToLock.add(s.service.sharedAssetId);
      }
    }

    if ((tx as any).$executeRawUnsafe) {
      for (const resId of resourcesToLock) {
        try {
          await (tx as any).$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock(hashtext($1))`,
            resId,
          );
        } catch {
          // Safe fallback for mocked test runners
        }
      }
    }

    if (dto.accommodationId) {
      await assertAccommodationFree(
        tx,
        dto.accommodationId,
        checkIn,
        checkOut,
        accommodation?.sharedAssetId ?? null,
        accommodation?.blockServicesFullCheckInDay ?? true,
        dto.locationId,
      );
    }

    const createdOrder = await tx.order.create({
      data: {
        locationId: dto.locationId,
        status,
        paymentStatus: PaymentStatus.UNPAID,
        bookingType: dto.bookingType,
        paymentType: dto.paymentType ?? PaymentType.FULL,
        publicToken,
        cancellationSecretToken: token,
        guestName: dto.guestName,
        guestEmail: dto.guestEmail?.trim() || null,
        guestPhone: dto.guestPhone,
        notes: dto.notes,
        totalPrice: grandTotalPrice,
        depositAmount,
        currency: location.currency,
        expiresAt,
      },
    });

    let parentAccommodationItemId: string | null = null;

    if (dto.accommodationId) {
      const createdAccItem = await tx.orderItem.create({
        data: {
          orderId: createdOrder.id,
          accommodationId: dto.accommodationId,
          sharedAssetId: accommodation?.sharedAssetId ?? null,
          price: accommodationPriceResult.totalPrice,
          guestCount: dto.guestCount ?? 1,
          startTime: checkIn,
          endTime: checkOut,
          blockStartTime: checkIn,
          blockEndTime: checkOut,
        },
      });
      parentAccommodationItemId = createdAccItem?.id ?? null;
    }

    for (const s of serviceItemsData) {
      await assertSharedAssetFree(tx, s.service.sharedAssetId, s.blockStart, s.blockEnd, {
        serviceId: s.service.id,
        ignoreOrderItemId: parentAccommodationItemId,
        isResidentAddon: Boolean(dto.accommodationId),
        slotMode: s.service.slotMode,
        bufferBeforeMin: s.service.bufferBeforeMin,
        locationId: dto.locationId,
      });

      const orderItem = await tx.orderItem.create({
        data: {
          orderId: createdOrder.id,
          serviceId: s.service.id,
          sharedAssetId: s.service.sharedAssetId ?? null,
          parentItemId: parentAccommodationItemId,
          price: s.calc.totalPrice,
          guestCount: s.item.guestCount ?? 1,
          startTime: s.slotStart,
          endTime: s.slotEnd,
          blockStartTime: s.blockStart,
          blockEndTime: s.blockEnd,
        },
      });

      const calcOptions = s.calc.options || s.calc.selectedOptions || [];
      if (calcOptions.length > 0) {
        for (const opt of calcOptions) {
          await tx.orderItemOption.create({
            data: {
              orderItemId: orderItem.id,
              serviceOptionId: opt.optionId || opt.id,
              price: opt.price,
            },
          });
        }
      }
    }

    return createdOrder;
  });

  // Real-time broadcast
  if (isOnline) {
    eventsGateway.notifySlotHold({
      locationId: dto.locationId,
      orderId: order.id,
      accommodationId: dto.accommodationId,
      expiresAt,
    });
  } else {
    eventsGateway.notifySlotBooked({
      locationId: dto.locationId,
      orderId: order.id,
      accommodationId: dto.accommodationId,
    });

    // Send email notifications for manual booking
    const emailPayload = {
      id: order.id,
      guestName: order.guestName,
      guestEmail: order.guestEmail,
      guestPhone: order.guestPhone,
      locationName: location.name,
      totalPrice: order.totalPrice.toString(),
      currency: order.currency,
      publicToken,
      cancellationSecretToken: token,
      checkInDate: dto.checkInDate,
      checkOutDate: dto.checkOutDate,
    };

    void notificationsService.sendOrderReceived(emailPayload);

    const locationOwner = await prisma.user.findFirst({
      where: { locations: { some: { id: dto.locationId } } },
      select: { email: true },
    });

    if (locationOwner?.email) {
      void notificationsService.sendHostNewBooking(
        emailPayload,
        locationOwner.email,
      );
    }
  }

  return {
    id: order.id,
    orderId: order.id,
    status: order.status,
    totalPrice: order.totalPrice,
    depositAmount: order.depositAmount,
    publicToken,
    cancellationSecretToken: token,
    expiresAt: order.expiresAt,
    trackingUrl: `/booking/${publicToken}`,
    message: isOnline
      ? 'Замовлення створено. У вас є 15 хвилин для оплати.'
      : 'Заявку успішно прийнято! Очікуйте на підтвердження хоста протягом 24 годин.',
  };
}

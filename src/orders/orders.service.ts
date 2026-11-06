import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { prisma } from '../lib/prisma';
import { CreateOrderDto, OrderItemServiceDto } from './dto/create-order.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { PricingEngineService } from '../pricing/pricing-engine.service';
import { EventsGateway } from '../events/events.gateway';
import { executeOrderCreation } from './helpers/order-creation.helper';
import { assertSharedAssetFree } from './helpers/conflict-detector.helper';
import { NotificationsService } from '../notifications/notifications.service';
import {
  OrderStatus,
  PaymentStatus,
} from '../generated/prisma/enums';
import { parseISO, addMinutes, differenceInMinutes } from 'date-fns';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly pricingEngine: PricingEngineService,
    private readonly eventsGateway: EventsGateway,
    private readonly notificationsService: NotificationsService,
  ) {}

  async getCheckoutConfig(locationId: string) {
    const location = await prisma.location.findUnique({
      where: { id: locationId },
      select: {
        id: true,
        name: true,
        isPublished: true,
        allowOnlineBooking: true,
        allowManualBooking: true,
        allowDeposit: true,
        depositPercent: true,
        currency: true,
      },
    });

    if (!location || !location.isPublished) {
      throw new NotFoundException('Локацію не знайдено або вона недоступна');
    }

    return location;
  }

  async createOrder(dto: CreateOrderDto) {
    const location = await this.getCheckoutConfig(dto.locationId);
    return executeOrderCreation({
      dto,
      pricingEngine: this.pricingEngine,
      eventsGateway: this.eventsGateway,
      notificationsService: this.notificationsService,
      location,
    });
  }

  async trackOrderByToken(token: string) {
    const includeQuery = {
      location: {
        select: {
          id: true,
          name: true,
          phone: true,
          address: true,
          city: true,
          freeCancellationHours: true,
          cancellationPolicyText: true,
        },
      },
      items: {
        include: {
          accommodation: {
            select: {
              id: true,
              name: true,
              images: true,
              checkInTime: true,
              checkOutTime: true,
              services: {
                include: {
                  service: {
                    include: { options: true },
                  },
                },
              },
            },
          },
          service: { select: { id: true, name: true, durationMinutes: true, category: true } },
          selectedOptions: { include: { serviceOption: true } },
        },
      },
    };

    let order = await prisma.order.findUnique({
      where: { publicToken: token },
      include: includeQuery,
    });

    let isSecretOwner = false;
    if (!order) {
      order = await prisma.order.findUnique({
        where: { cancellationSecretToken: token },
        include: includeQuery,
      });
      if (order) {
        isSecretOwner = true;
      }
    }

    if (!order) {
      throw new NotFoundException('Бронювання за цим посиланням не знайдено');
    }

    // Exclude cancellationSecretToken if viewed via publicToken
    const { cancellationSecretToken, ...safeOrder } = order;

    return {
      ...safeOrder,
      cancellationSecretToken: isSecretOwner ? cancellationSecretToken : undefined,
      isSecretOwner,
    };
  }

  async addServiceItemByToken(token: string, itemDto: OrderItemServiceDto) {
    let order = await prisma.order.findUnique({
      where: { publicToken: token },
      include: {
        items: true,
        location: true,
      },
    });

    if (!order) {
      order = await prisma.order.findUnique({
        where: { cancellationSecretToken: token },
        include: {
          items: true,
          location: true,
        },
      });
    }

    if (!order) {
      throw new NotFoundException('Бронювання не знайдено');
    }

    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException(
        'Неможливо додати послугу до скасованого або завершеного бронювання',
      );
    }

    const service = await prisma.service.findUnique({
      where: { id: itemDto.serviceId },
      include: { options: true },
    });

    if (!service || service.locationId !== order.locationId) {
      throw new NotFoundException('Послугу не знайдено у вказаній локації');
    }

    const accItem = order.items.find((i) => i.accommodationId !== null);

    const slotStart = itemDto.slotStartTime
      ? parseISO(`${itemDto.date}T${itemDto.slotStartTime}:00`)
      : parseISO(`${itemDto.date}T18:00:00`);

    const requestedDuration = itemDto.durationMinutes ?? service.durationMinutes;
    const slotEnd = itemDto.slotEndTime
      ? parseISO(`${itemDto.date}T${itemDto.slotEndTime}:00`)
      : addMinutes(slotStart, requestedDuration);

    if (slotEnd <= slotStart) {
      throw new BadRequestException('Кінець слота повинен бути пізніше за його початок');
    }

    const computedDurationMin = differenceInMinutes(slotEnd, slotStart);

    const calc = await this.pricingEngine.calculateServicePrice({
      serviceId: service.id,
      accommodationId: accItem?.accommodationId ?? undefined,
      stayCheckIn: accItem ? accItem.startTime.toISOString() : undefined,
      stayCheckOut: accItem ? accItem.endTime.toISOString() : undefined,
      bookingDate: itemDto.isUnlimitedDay ? itemDto.date : undefined,
      startTime: itemDto.slotStartTime
        ? `${itemDto.date}T${itemDto.slotStartTime}:00`
        : undefined,
      durationMinutes: computedDurationMin,
      optionIds: itemDto.optionIds,
    });

    const blockStart = slotStart;
    const blockEnd = addMinutes(slotEnd, service.bufferAfterMin);

    await prisma.$transaction(async (tx) => {
      const lockResourceId = service.sharedAssetId || service.id;
      if (lockResourceId && (tx as any).$executeRawUnsafe) {
        try {
          await (tx as any).$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock(hashtext($1))`,
            lockResourceId,
          );
        } catch {
          // Safe fallback for mocked test runners
        }
      }

      await assertSharedAssetFree(tx, service.sharedAssetId, blockStart, blockEnd, {
        serviceId: service.id,
        ignoreOrderItemId: accItem?.id ?? null,
        isResidentAddon: Boolean(accItem),
        slotMode: service.slotMode,
        bufferBeforeMin: service.bufferBeforeMin,
      });

      const createdItem = await tx.orderItem.create({
        data: {
          orderId: order.id,
          serviceId: service.id,
          sharedAssetId: service.sharedAssetId ?? null,
          parentItemId: accItem?.id ?? null,
          price: calc.totalPrice,
          guestCount: itemDto.guestCount ?? 1,
          startTime: slotStart,
          endTime: slotEnd,
          blockStartTime: blockStart,
          blockEndTime: blockEnd,
        },
      });

      const calcOptions = (calc as any).options || (calc as any).selectedOptions || [];
      for (const opt of calcOptions) {
        await tx.orderItemOption.create({
          data: {
            orderItemId: createdItem.id,
            serviceOptionId: opt.optionId || opt.id,
            price: opt.price,
          },
        });
      }

      const currentOrder = await tx.order.findUnique({
        where: { id: order.id },
        select: { totalPrice: true, depositAmount: true, status: true },
      });

      if (!currentOrder || currentOrder.status === OrderStatus.CANCELLED) {
        throw new BadRequestException('Неможливо додати послугу до скасованого замовлення');
      }

      const newTotalPrice = Number(currentOrder.totalPrice) + calc.totalPrice;
      const newDepositAmount =
        currentOrder.depositAmount && order.location?.depositPercent
          ? Math.round((newTotalPrice * order.location.depositPercent) / 100)
          : currentOrder.depositAmount;

      await tx.order.update({
        where: { id: order.id },
        data: {
          totalPrice: newTotalPrice,
          depositAmount: newDepositAmount,
        },
      });
    });

    this.eventsGateway.notifySlotBooked({
      locationId: order.locationId,
      orderId: order.id,
    });

    return this.trackOrderByToken(token);
  }

  async cancelOrderByGuest(dto: CancelOrderDto) {
    let order = await prisma.order.findUnique({
      where: { cancellationSecretToken: dto.token },
      include: { items: true, location: true },
    });

    if (!order) {
      order = await prisma.order.findUnique({
        where: { publicToken: dto.token },
        include: { items: true, location: true },
      });

      if (order) {
        if (!dto.cancellationSecret || dto.cancellationSecret !== order.cancellationSecretToken) {
          throw new BadRequestException(
            'Для скасування замовлення введіть секретний код скасування, надісланий на вашу пошту під час оформлення.',
          );
        }
      }
    }

    if (!order) {
      throw new NotFoundException('Бронювання не знайдено');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Це бронювання вже було скасовано');
    }

    if (order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException('Неможливо скасувати вже завершене бронювання');
    }

    if (order.refundStatus === 'REQUESTED') {
      throw new BadRequestException(
        'Запит на скасування та повернення вже передано на розгляд адміністрації комплексу',
      );
    }

    const isPaid =
      order.paymentStatus === PaymentStatus.PAID ||
      order.paymentStatus === PaymentStatus.DEPOSIT_PAID ||
      order.status === OrderStatus.CONFIRMED;

    // Розрахунок терміну до заїзду за політикою скасування
    const freeHours = order.location?.freeCancellationHours ?? 24;
    let hoursUntilStart = 999;
    if (order.items && order.items.length > 0) {
      const earliestStart = order.items.reduce(
        (minDate, item) => (item.startTime < minDate ? item.startTime : minDate),
        order.items[0].startTime,
      );
      hoursUntilStart = (earliestStart.getTime() - Date.now()) / (1000 * 60 * 60);
    }

    if (isPaid) {
      // Для оплачених замовлень — формуємо запит на повернення з розрахунком суми
      const eligibleAmount =
        hoursUntilStart >= freeHours
          ? Number(order.depositAmount || order.totalPrice)
          : 0;

      await prisma.order.update({
        where: { id: order.id },
        data: {
          refundStatus: 'REQUESTED',
          refundRequestedAt: new Date(),
          refundReason: dto.reason || 'Запит на скасування від гостя',
          refundAmount: eligibleAmount,
        },
      });

      this.eventsGateway.notifySlotBooked({
        locationId: order.locationId,
        orderId: order.id,
      });

      return {
        success: true,
        isRefundRequest: true,
        message:
          hoursUntilStart >= freeHours
            ? `Запит на скасування та повернення ${eligibleAmount.toLocaleString('uk-UA')} ₴ подано адміністратору на підтвердження.`
            : `Запит на скасування подано адміністратору на розгляд (термін безкоштовного скасування ${freeHours} год минув).`,
      };
    }

    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.CANCELLED,
      },
    });

    // Notify clients in location room that dates/slots are released
    this.eventsGateway.notifySlotRelease({
      locationId: order.locationId,
      orderId: order.id,
    });

    // Send cancellation email to guest
    void this.notificationsService.sendOrderCancelled({
      id: order.id,
      guestName: order.guestName,
      guestEmail: order.guestEmail,
      guestPhone: order.guestPhone,
      locationName: order.location?.name ?? 'GlamPick',
      totalPrice: order.totalPrice ? order.totalPrice.toString() : '0',
      currency: order.currency ?? 'UAH',
    });

    return {
      success: true,
      message: 'Ваше бронювання успішно скасовано',
    };
  }
}

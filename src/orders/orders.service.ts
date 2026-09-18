import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { prisma } from '../lib/prisma';
import { CreateOrderDto } from './dto/create-order.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { PricingEngineService } from '../pricing/pricing-engine.service';
import { EventsGateway } from '../events/events.gateway';
import {
  validateHostPolicies,
  validateAccommodationStay,
} from './helpers/order-validation.helper';
import {
  assertAccommodationFree,
  assertSharedAssetFree,
} from './helpers/conflict-detector.helper';
import { NotificationsService } from '../notifications/notifications.service';
import {
  BookingType,
  OrderStatus,
  PaymentStatus,
  PaymentType,
} from '../generated/prisma/enums';
import { randomUUID } from 'crypto';
import { parseISO, addMinutes, subMinutes } from 'date-fns';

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
        allowManualBooking: true,
        allowDeposit: true,
        depositPercent: true,
        currency: true,
        owner: { select: { email: true } },
      },
    });

    if (!location || !location.isPublished) {
      throw new NotFoundException('Локацію не знайдено або вона недоступна');
    }

    return location;
  }

  async createOrder(dto: CreateOrderDto) {
    const location = await this.getCheckoutConfig(dto.locationId);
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
        await this.pricingEngine.calculateAccommodationPrice({
          accommodationId: dto.accommodationId,
          checkIn: dto.checkInDate!,
          checkOut: dto.checkOutDate!,
          guestCount: dto.guestCount ?? 1,
        });
    }

    // Process services pricing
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

        const startTimeIso = item.slotStartTime
          ? `${item.date}T${item.slotStartTime}:00`
          : undefined;

        const calc = await this.pricingEngine.calculateServicePrice({
          serviceId: item.serviceId,
          accommodationId: dto.accommodationId,
          stayCheckIn: dto.checkInDate ? `${dto.checkInDate}T14:00:00` : undefined,
          stayCheckOut: dto.checkOutDate ? `${dto.checkOutDate}T12:00:00` : undefined,
          bookingDate: item.isUnlimitedDay ? item.date : undefined,
          startTime: startTimeIso,
          durationMinutes: service.durationMinutes,
          optionIds: item.optionIds,
        });

        servicesTotal += calc.totalPrice;

        const slotStart = item.slotStartTime
          ? parseISO(`${item.date}T${item.slotStartTime}:00`)
          : parseISO(`${item.date}T00:00:00`);
        const slotEnd = item.slotEndTime
          ? parseISO(`${item.date}T${item.slotEndTime}:00`)
          : addMinutes(slotStart, service.durationMinutes);

        serviceItemsData.push({
          service,
          calc,
          slotStart,
          slotEnd,
          blockStart: subMinutes(slotStart, service.bufferBeforeMin),
          blockEnd: addMinutes(slotEnd, service.bufferAfterMin),
          item,
        });
      }
    }

    const grandTotalPrice = (accommodationPriceResult?.totalPrice ?? 0) + servicesTotal;
    let depositAmount: number | null = null;

    if (location.allowDeposit && dto.paymentType === PaymentType.DEPOSIT) {
      const percent = location.depositPercent ?? 30;
      depositAmount = Math.round((grandTotalPrice * percent) / 100);
    }

    const token = randomUUID();
    const isOnline = dto.bookingType === BookingType.ONLINE_PAYMENT;
    const status = isOnline ? OrderStatus.PENDING_PAYMENT : OrderStatus.PENDING_CONFIRMATION;
    const expiresAt = isOnline ? new Date(Date.now() + 15 * 60 * 1000) : null;

    const checkIn = dto.checkInDate ? parseISO(`${dto.checkInDate}T14:00:00`) : new Date();
    const checkOut = dto.checkOutDate ? parseISO(`${dto.checkOutDate}T12:00:00`) : new Date();

    // Atomic transaction to prevent double booking
    const order = await prisma.$transaction(async (tx) => {
      if (dto.accommodationId) {
        await assertAccommodationFree(tx, dto.accommodationId, checkIn, checkOut);
      }

      for (const s of serviceItemsData) {
        await assertSharedAssetFree(tx, s.service.sharedAssetId, s.blockStart, s.blockEnd);
      }

      const createdOrder = await tx.order.create({
        data: {
          locationId: dto.locationId,
          status,
          paymentStatus: PaymentStatus.UNPAID,
          bookingType: dto.bookingType,
          paymentType: dto.paymentType ?? PaymentType.FULL,
          cancellationSecretToken: token,
          guestName: dto.guestName,
          guestEmail: dto.guestEmail,
          guestPhone: dto.guestPhone,
          notes: dto.notes,
          totalPrice: grandTotalPrice,
          depositAmount,
          currency: location.currency,
          expiresAt,
        },
      });

      if (dto.accommodationId) {
        await tx.orderItem.create({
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
      }

      for (const s of serviceItemsData) {
        const orderItem = await tx.orderItem.create({
          data: {
            orderId: createdOrder.id,
            serviceId: s.service.id,
            sharedAssetId: s.service.sharedAssetId ?? null,
            price: s.calc.totalPrice,
            guestCount: s.item.guestCount ?? 1,
            startTime: s.slotStart,
            endTime: s.slotEnd,
            blockStartTime: s.blockStart,
            blockEndTime: s.blockEnd,
          },
        });

        if (s.calc.selectedOptions && s.calc.selectedOptions.length > 0) {
          for (const opt of s.calc.selectedOptions) {
            await tx.orderItemOption.create({
              data: {
                orderItemId: orderItem.id,
                serviceOptionId: opt.id,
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
      this.eventsGateway.notifySlotHold({
        locationId: dto.locationId,
        orderId: order.id,
        accommodationId: dto.accommodationId,
        expiresAt,
      });
    } else {
      this.eventsGateway.notifySlotBooked({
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
        cancellationSecretToken: token,
        checkInDate: dto.checkInDate,
        checkOutDate: dto.checkOutDate,
      };

      void this.notificationsService.sendOrderReceived(emailPayload);

      if (location.owner?.email) {
        void this.notificationsService.sendHostNewBooking(
          emailPayload,
          location.owner.email,
        );
      }
    }

    return {
      orderId: order.id,
      status: order.status,
      totalPrice: order.totalPrice,
      depositAmount: order.depositAmount,
      cancellationSecretToken: token,
      expiresAt: order.expiresAt,
      trackingUrl: `/api/orders/track/${token}`,
      message: isOnline
        ? 'Замовлення створено. У вас є 15 хвилин для оплати.'
        : 'Заявку успішно прийнято! Очікуйте на дзвінок хоста для підтвердження.',
    };
  }

  async trackOrderByToken(token: string) {
    const order = await prisma.order.findUnique({
      where: { cancellationSecretToken: token },
      include: {
        location: { select: { id: true, name: true, phone: true, address: true, city: true } },
        items: {
          include: {
            accommodation: { select: { id: true, name: true, images: true } },
            service: { select: { id: true, name: true, durationMinutes: true } },
            selectedOptions: { include: { serviceOption: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Бронювання за цим посиланням не знайдено');
    }

    return order;
  }

  async cancelOrderByGuest(dto: CancelOrderDto) {
    const order = await prisma.order.findUnique({
      where: { cancellationSecretToken: dto.token },
      include: { items: true, location: true },
    });

    if (!order) {
      throw new NotFoundException('Бронювання не знайдено');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Це бронювання вже було скасовано');
    }

    if (order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException('Неможливо скасувати вже завершене бронювання');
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

import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { OrderFilterDto } from './dto/order-filter.dto';
import { AddServiceItemDto } from './dto/add-service-item.dto';
import { LocationsService } from '@/locations/locations.service';
import { NotificationsService } from '@/notifications/notifications.service';
import { EventsGateway } from '@/events/events.gateway';
import { assertSharedAssetFree } from '@/orders/helpers/conflict-detector.helper';
import { Role, OrderStatus, PaymentStatus } from '@/generated/prisma/enums';
import { addMinutes, subMinutes, format } from 'date-fns';

@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly locationsService: LocationsService,
    private readonly notificationsService: NotificationsService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  // 1. Отримати список замовлень для локації
  async findAllByLocation(locationId: string, filter: OrderFilterDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    const where: any = { locationId };
    if ((filter as any).status === 'REFUND_REQUESTED' || (filter as any).refundStatus === 'REQUESTED') {
      where.refundStatus = 'REQUESTED';
    } else {
      if (filter.status) where.status = filter.status;
      if (filter.paymentStatus) where.paymentStatus = filter.paymentStatus;
    }

    return await prisma.order.findMany({
      where,
      include: {
        items: {
          include: {
            accommodation: { select: { id: true, name: true } },
            service: { select: { id: true, name: true, category: true } },
            selectedOptions: {
              include: { serviceOption: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // 2. Отримати детальну інформацію про замовлення
  async findOne(id: string, userId: string, role: Role) {
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        location: true,
        items: {
          include: {
            accommodation: true,
            service: true,
            sharedAsset: true,
            selectedOptions: {
              include: {
                serviceOption: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Замовлення з ID ${id} не знайдено`);
    }

    if (order.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього замовлення');
    }

    return order;
  }

  // 3. Підтвердити замовлення (ручне підтвердження хостом)
  async confirm(id: string, userId: string, role: Role) {
    const order = await this.findOne(id, userId, role);

    if (order.status === OrderStatus.CONFIRMED) {
      return order;
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Неможливо підтвердити вже скасоване замовлення');
    }
    if (order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException('Замовлення вже успішно завершено');
    }

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.CONFIRMED,
        expiresAt: null, // Очищаємо 24-годинний таймер очікування підтвердження
      },
    });

    // Notify WS clients
    this.eventsGateway.notifySlotBooked({
      locationId: order.locationId,
      orderId: order.id,
    });

    // Send confirmation email to guest
    const accItem = order.items?.find((i) => i.accommodationId !== null);
    void this.notificationsService.sendOrderConfirmed({
      id: order.id,
      guestName: order.guestName,
      guestEmail: order.guestEmail,
      guestPhone: order.guestPhone,
      locationName: order.location?.name ?? 'GlamPick',
      totalPrice: order.totalPrice ? order.totalPrice.toString() : '0',
      currency: order.currency ?? 'UAH',
      cancellationSecretToken: order.cancellationSecretToken,
      checkInDate: accItem ? format(accItem.startTime, 'yyyy-MM-dd') : undefined,
      checkOutDate: accItem ? format(accItem.endTime, 'yyyy-MM-dd') : undefined,
    });

    return updated;
  }

  // 4. Позначити як оплачене (наприклад, готівка або термінал на місці)
  async markPaid(id: string, userId: string, role: Role) {
    const order = await this.findOne(id, userId, role);

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Неможливо позначити оплаченим скасоване замовлення');
    }

    return await prisma.order.update({
      where: { id },
      data: {
        paymentStatus: PaymentStatus.PAID,
      },
    });
  }

  // 5. Скасувати замовлення
  async cancel(id: string, userId: string, role: Role) {
    const order = await this.findOne(id, userId, role);

    if (order.status === OrderStatus.CANCELLED) {
      return order;
    }
    if (order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException('Неможливо скасувати вже завершене замовлення');
    }

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.CANCELLED,
      },
    });

    // Notify WS clients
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

    return updated;
  }

  // 5.1. Завершити замовлення (COMPLETED)
  async complete(id: string, userId: string, role: Role) {
    const order = await this.findOne(id, userId, role);

    if (order.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException('Завершити можна лише підтверджене замовлення');
    }

    return await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.COMPLETED,
      },
    });
  }

  // 5.2. Повернути кошти та скасувати (REFUNDED)
  async refund(id: string, userId: string, role: Role) {
    const order = await this.findOne(id, userId, role);

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.REFUNDED,
        refundStatus: 'APPROVED',
        refundProcessedAt: new Date(),
      },
    });

    this.eventsGateway.notifySlotRelease({
      locationId: order.locationId,
      orderId: order.id,
    });

    return updated;
  }

  // 5.3. Схвалити запит гостя на повернення коштів
  async approveRefund(id: string, userId: string, role: Role) {
    const order = await this.findOne(id, userId, role);

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.CANCELLED,
        paymentStatus: PaymentStatus.REFUNDED,
        refundStatus: 'APPROVED',
        refundProcessedAt: new Date(),
      },
    });

    this.eventsGateway.notifySlotRelease({
      locationId: order.locationId,
      orderId: order.id,
    });

    void this.notificationsService.sendOrderCancelled({
      id: order.id,
      guestName: order.guestName,
      guestEmail: order.guestEmail,
      guestPhone: order.guestPhone,
      locationName: order.location?.name ?? 'GlamPick',
      totalPrice: order.totalPrice ? order.totalPrice.toString() : '0',
      currency: order.currency ?? 'UAH',
    });

    return updated;
  }

  // 5.4. Відхилити запит гостя на повернення коштів
  async rejectRefund(id: string, note: string | undefined, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    const updated = await prisma.order.update({
      where: { id },
      data: {
        refundStatus: 'REJECTED',
        refundHostNote: note,
        refundProcessedAt: new Date(),
      },
    });

    return updated;
  }

  // 6. Додати послугу до замовлення на місці (наприклад, чан/джакузі під час проживання)
  async addServiceItem(orderId: string, dto: AddServiceItemDto, userId: string, role: Role) {
    const order = await this.findOne(orderId, userId, role);

    const service = await prisma.service.findUnique({
      where: { id: dto.serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Послугу з ID ${dto.serviceId} не знайдено`);
    }

    if (service.locationId !== order.locationId) {
      throw new BadRequestException('Послуга повинна належати до тієї ж локації, що й замовлення');
    }

    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);
    if (startTime >= endTime) {
      throw new BadRequestException('Початковий час має бути раніше за кінцевий');
    }

    const bufferBefore = service.bufferBeforeMin ?? 0;
    const bufferAfter = service.bufferAfterMin ?? 0;
    const blockStartTime = bufferBefore > 0 ? subMinutes(startTime, bufferBefore) : startTime;
    const blockEndTime = bufferAfter > 0 ? addMinutes(endTime, bufferAfter) : endTime;
    const itemPrice = dto.customPrice !== undefined ? dto.customPrice : Number(service.basePrice);

    const accItem = order.items?.find((i) => i.accommodationId !== null);

    return await prisma.$transaction(async (tx) => {
      // PostgreSQL Advisory lock on the shared physical asset or service
      const lockId = service.sharedAssetId || service.id;
      if (lockId && (tx as any).$executeRawUnsafe) {
        try {
          await (tx as any).$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock(hashtext($1))`,
            lockId,
          );
        } catch {
          // ignore
        }
      }

      // Перевірка зайнятості SharedAsset з урахуванням прав мешканця котеджу
      await assertSharedAssetFree(tx, service.sharedAssetId, blockStartTime, blockEndTime, {
        serviceId: service.id,
        ignoreOrderItemId: accItem?.id ?? null,
        isResidentAddon: Boolean(accItem),
        slotMode: service.slotMode,
        bufferBeforeMin: service.bufferBeforeMin,
        locationId: order.locationId,
      });

      // Створюємо елемент замовлення
      const item = await tx.orderItem.create({
        data: {
          orderId,
          serviceId: service.id,
          sharedAssetId: service.sharedAssetId,
          parentItemId: accItem?.id ?? null,
          price: itemPrice,
          guestCount: dto.guestCount ?? 1,
          startTime,
          endTime,
          blockStartTime,
          blockEndTime,
        },
        include: {
          service: true,
        },
      });

      // Оновлюємо загальну вартість замовлення
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          totalPrice: {
            increment: itemPrice,
          },
        },
        include: {
          items: true,
        },
      });

      this.eventsGateway.notifySlotBooked({
        locationId: order.locationId,
        orderId: order.id,
        serviceId: service.id,
      });

      return {
        item,
        order: updatedOrder,
      };
    });
  }
}

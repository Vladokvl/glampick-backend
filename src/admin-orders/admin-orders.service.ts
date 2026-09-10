import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { OrderFilterDto } from './dto/order-filter.dto';
import { AddServiceItemDto } from './dto/add-service-item.dto';
import { LocationsService } from '@/locations/locations.service';
import { Role, OrderStatus, PaymentStatus } from '@/generated/prisma/enums';
import { addMinutes, subMinutes } from 'date-fns';

@Injectable()
export class AdminOrdersService {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Отримати список замовлень для локації
  async findAllByLocation(locationId: string, filter: OrderFilterDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    const where: any = { locationId };
    if (filter.status) where.status = filter.status;
    if (filter.paymentStatus) where.paymentStatus = filter.paymentStatus;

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
    await this.findOne(id, userId, role);

    return await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.CONFIRMED,
      },
    });
  }

  // 4. Позначити як оплачене (наприклад, готівка або термінал на місці)
  async markPaid(id: string, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    return await prisma.order.update({
      where: { id },
      data: {
        paymentStatus: PaymentStatus.PAID,
      },
    });
  }

  // 5. Скасувати замовлення
  async cancel(id: string, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    return await prisma.order.update({
      where: { id },
      data: {
        status: OrderStatus.CANCELLED,
      },
    });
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

    const blockStartTime = subMinutes(startTime, service.bufferBeforeMin);
    const blockEndTime = addMinutes(endTime, service.bufferAfterMin);
    const itemPrice = dto.customPrice !== undefined ? dto.customPrice : Number(service.basePrice);

    return await prisma.$transaction(async (tx) => {
      // Створюємо елемент замовлення
      const item = await tx.orderItem.create({
        data: {
          orderId,
          serviceId: service.id,
          sharedAssetId: service.sharedAssetId,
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

      return {
        item,
        order: updatedOrder,
      };
    });
  }
}

import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { CreateServiceOptionDto } from './dto/create-service-option.dto';
import { UpdateServiceOptionDto } from './dto/update-service-option.dto';
import { LocationsService } from '@/locations/locations.service';
import { Role, SlotGenerationMode, OrderStatus } from '@/generated/prisma/enums';

@Injectable()
export class ServicesService {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Створити послугу
  async create(locationId: string, dto: CreateServiceDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    if (dto.pricingTemplateId) {
      const template = await prisma.pricingTemplate.findUnique({
        where: { id: dto.pricingTemplateId },
      });
      if (!template || template.locationId !== locationId) {
        throw new BadRequestException('Вказаний шаблон тарифів не існує в межах цієї локації');
      }
    }

    let resolvedSharedAssetId = dto.sharedAssetId;

    if (resolvedSharedAssetId) {
      const asset = await prisma.sharedAsset.findUnique({
        where: { id: resolvedSharedAssetId },
      });
      if (!asset || asset.locationId !== locationId) {
        throw new BadRequestException('Вказаний спільний ресурс не існує в межах цієї локації');
      }
    } else if (dto.autoCreateSharedAsset) {
      const createdAsset = await prisma.sharedAsset.create({
        data: {
          locationId,
          name: `Зона / Об’єкт: ${dto.name}`,
        },
      });
      resolvedSharedAssetId = createdAsset.id;
    }

    return await prisma.service.create({
      data: {
        locationId,
        category: dto.category,
        name: dto.name,
        description: dto.description,
        images: dto.images ?? [],
        pricingTemplateId: dto.pricingTemplateId,
        basePrice: dto.basePrice,
        durationMinutes: dto.durationMinutes ?? 120,
        pricePerExtraHour: dto.pricePerExtraHour,
        capacityMax: dto.capacityMax ?? 6,
        sharedAssetId: resolvedSharedAssetId,
        bufferBeforeMin: dto.bufferBeforeMin ?? 30,
        bufferAfterMin: dto.bufferAfterMin ?? 30,
        minNoticeHours: dto.minNoticeHours ?? 2,
        slotMode: dto.slotMode ?? SlotGenerationMode.DYNAMIC_STEP,
        slotStepMinutes: dto.slotStepMinutes ?? 60,
        fixedSlotTimes: dto.fixedSlotTimes ?? [],
        isStandalone: dto.isStandalone ?? true,
        isActive: dto.isActive ?? true,
      },
      include: {
        pricingTemplate: true,
        sharedAsset: true,
        options: true,
      },
    });
  }

  // 2. Отримати всі послуги локації
  async findAllByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.service.findMany({
      where: { locationId },
      include: {
        pricingTemplate: true,
        sharedAsset: true,
        options: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // 3. Отримати конкретну послугу
  async findOne(id: string, userId: string, role: Role) {
    const service = await prisma.service.findUnique({
      where: { id },
      include: {
        location: { select: { id: true, ownerId: true } },
        pricingTemplate: true,
        sharedAsset: true,
        options: true,
        seasons: true,
        blackouts: true,
      },
    });

    if (!service) {
      throw new NotFoundException(`Послугу з ID ${id} не знайдено`);
    }

    if (service.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цієї послуги');
    }

    return service;
  }

  // 4. Оновити послугу
  async update(id: string, dto: UpdateServiceDto, userId: string, role: Role) {
    const existing = await this.findOne(id, userId, role);

    if (dto.pricingTemplateId) {
      const template = await prisma.pricingTemplate.findUnique({
        where: { id: dto.pricingTemplateId },
      });
      if (!template || template.locationId !== existing.locationId) {
        throw new BadRequestException('Вказаний шаблон тарифів не існує в межах цієї локації');
      }
    }

    if (dto.sharedAssetId) {
      const asset = await prisma.sharedAsset.findUnique({
        where: { id: dto.sharedAssetId },
      });
      if (!asset || asset.locationId !== existing.locationId) {
        throw new BadRequestException('Вказаний спільний ресурс не існує в межах цієї локації');
      }
    } else if (dto.autoCreateSharedAsset) {
      const createdAsset = await prisma.sharedAsset.create({
        data: {
          locationId: existing.locationId,
          name: `Зона / Об’єкт: ${dto.name || existing.name}`,
        },
      });
      dto.sharedAssetId = createdAsset.id;
    }

    const { autoCreateSharedAsset: _ignore, ...updateData } = dto;

    return await prisma.service.update({
      where: { id },
      data: updateData,
      include: {
        pricingTemplate: true,
        sharedAsset: true,
        options: true,
      },
    });
  }

  // 5. Видалити послугу
  async remove(id: string, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    const hasActiveBookings = await prisma.orderItem.findFirst({
      where: {
        serviceId: id,
        endTime: { gte: new Date() },
        order: {
          status: {
            in: [
              OrderStatus.CONFIRMED,
              OrderStatus.PENDING_CONFIRMATION,
              OrderStatus.PENDING_PAYMENT,
            ],
          },
        },
      },
    });

    if (hasActiveBookings) {
      return await prisma.service.update({
        where: { id },
        data: { isActive: false },
      });
    }

    return await prisma.service.delete({
      where: { id },
    });
  }

  // ─── Опції послуги ─────────────────────────────

  // 6. Додати опцію до послуги
  async addOption(serviceId: string, dto: CreateServiceOptionDto, userId: string, role: Role) {
    await this.findOne(serviceId, userId, role);

    return await prisma.serviceOption.create({
      data: {
        serviceId,
        name: dto.name,
        price: dto.price,
        isRequired: dto.isRequired ?? false,
        isActive: dto.isActive ?? true,
      },
    });
  }

  // 7. Оновити опцію послуги
  async updateOption(optionId: string, dto: UpdateServiceOptionDto, userId: string, role: Role) {
    const option = await prisma.serviceOption.findUnique({
      where: { id: optionId },
      include: { service: { include: { location: true } } },
    });

    if (!option) {
      throw new NotFoundException(`Опцію з ID ${optionId} не знайдено`);
    }

    if (option.service.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цієї опції');
    }

    return await prisma.serviceOption.update({
      where: { id: optionId },
      data: dto,
    });
  }

  // 8. Видалити опцію послуги
  async removeOption(optionId: string, userId: string, role: Role) {
    const option = await prisma.serviceOption.findUnique({
      where: { id: optionId },
      include: { service: { include: { location: true } } },
    });

    if (!option) {
      throw new NotFoundException(`Опцію з ID ${optionId} не знайдено`);
    }

    if (option.service.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цієї опції');
    }

    return await prisma.serviceOption.delete({
      where: { id: optionId },
    });
  }
}

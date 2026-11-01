import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CreateAccommodationDto } from './dto/create-accommodation.dto';
import { UpdateAccommodationDto } from './dto/update-accommodation.dto';
import { LocationsService } from '@/locations/locations.service';
import { Role, OrderStatus } from '@/generated/prisma/enums';

@Injectable()
export class AccommodationsService {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Створити купол/будиночок
  async create(locationId: string, dto: CreateAccommodationDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    // Перевірка лімітів тарифного плану підписки хоста
    if (role !== Role.SUPER_ADMIN) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { subscriptionTier: true },
      });

      const tier = user?.subscriptionTier ?? 'FREE';
      const existingCount = await prisma.accommodation.count({
        where: {
          location: { ownerId: userId },
          isArchived: false,
        },
      });

      const maxAllowed = tier === 'EXTENDED' ? Infinity : tier === 'STANDARD' ? 5 : 1;
      if (existingCount >= maxAllowed) {
        throw new ForbiddenException(
          `Ви вичерпали ліміт котеджів для вашого тарифу (${tier}: максимум ${maxAllowed}). Будь ласка, оновіть тарифний план у розділі Підписки.`,
        );
      }
    }

    // Валідація pricingTemplateId (якщо передано)
    if (dto.pricingTemplateId) {
      const template = await prisma.pricingTemplate.findUnique({
        where: { id: dto.pricingTemplateId },
      });
      if (!template || template.locationId !== locationId) {
        throw new BadRequestException('Вказаний шаблон тарифів не існує в межах цієї локації');
      }
    }

    // Валідація sharedAssetId (якщо передано)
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
          name: `Територія / Зона: ${dto.name}`,
        },
      });
      resolvedSharedAssetId = createdAsset.id;
    }

    return await prisma.accommodation.create({
      data: {
        locationId,
        name: dto.name,
        description: dto.description,
        images: dto.images ?? [],
        area: dto.area,
        bedrooms: dto.bedrooms ?? 1,
        pricingTemplateId: dto.pricingTemplateId,
        pricePerNight: dto.pricePerNight,
        weekendPrice: dto.weekendPrice,
        capacityIncluded: dto.capacityIncluded ?? 2,
        capacityMax: dto.capacityMax ?? 4,
        extraGuestFee: dto.extraGuestFee ?? 0,
        sharedAssetId: resolvedSharedAssetId,
        checkInTime: dto.checkInTime ?? '14:00',
        checkOutTime: dto.checkOutTime ?? '11:00',
        cleaningBufferMin: dto.cleaningBufferMin ?? 180,
        minNights: dto.minNights ?? 1,
        minNoticeHours: dto.minNoticeHours ?? 0,
        blockServicesFullCheckInDay: dto.blockServicesFullCheckInDay ?? true,
        isActive: dto.isActive ?? true,
      },
      include: {
        pricingTemplate: true,
        sharedAsset: true,
      },
    });
  }

  // 2. Отримати всі будиночки локації
  async findAllByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.accommodation.findMany({
      where: { locationId },
      include: {
        pricingTemplate: true,
        sharedAsset: true,
        services: {
          include: {
            service: { select: { id: true, name: true, category: true, basePrice: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // 3. Отримати конкретний будиночок за ID
  async findOne(id: string, userId: string, role: Role) {
    const accommodation = await prisma.accommodation.findUnique({
      where: { id },
      include: {
        location: { select: { id: true, ownerId: true } },
        pricingTemplate: true,
        sharedAsset: true,
        services: {
          include: {
            service: true,
          },
        },
        seasons: true,
        blackouts: true,
      },
    });

    if (!accommodation) {
      throw new NotFoundException(`Житло з ID ${id} не знайдено`);
    }

    if (accommodation.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього житла');
    }

    return accommodation;
  }

  // 4. Оновити будиночок
  async update(id: string, dto: UpdateAccommodationDto, userId: string, role: Role) {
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
          name: `Територія / Зона: ${dto.name || existing.name}`,
        },
      });
      dto.sharedAssetId = createdAsset.id;
    }

    const { autoCreateSharedAsset: _ignore, ...updateData } = dto;

    return await prisma.accommodation.update({
      where: { id },
      data: updateData,
      include: {
        pricingTemplate: true,
        sharedAsset: true,
      },
    });
  }

  // 5. Видалити будиночок
  async remove(id: string, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    const hasActiveBookings = await prisma.orderItem.findFirst({
      where: {
        accommodationId: id,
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
      return await prisma.accommodation.update({
        where: { id },
        data: { isActive: false, isArchived: true },
      });
    }

    const anyBookings = await prisma.orderItem.findFirst({
      where: { accommodationId: id },
    });

    if (anyBookings) {
      return await prisma.accommodation.update({
        where: { id },
        data: { isActive: false, isArchived: true },
      });
    }

    return await prisma.accommodation.delete({
      where: { id },
    });
  }
}

import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { LinkServiceDto } from './dto/link-service.dto';
import { UpdateLinkDto } from './dto/update-link.dto';
import { Role } from '@/generated/prisma/enums';

@Injectable()
export class AccommodationServicesService {
  // 1. Прив'язати послугу до житла
  async link(
    accommodationId: string,
    serviceId: string,
    dto: LinkServiceDto,
    userId: string,
    role: Role,
  ) {
    const accommodation = await prisma.accommodation.findUnique({
      where: { id: accommodationId },
      include: { location: true },
    });

    if (!accommodation) {
      throw new NotFoundException(`Житло з ID ${accommodationId} не знайдено`);
    }

    if (accommodation.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього житла');
    }

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Послугу з ID ${serviceId} не знайдено`);
    }

    if (service.locationId !== accommodation.locationId) {
      throw new BadRequestException('Житло та послуга повинні належати до однієї локації');
    }

    // Автоматична синхронізація спільного фізичного об'єкта (SharedAsset) між послугою та будиночком
    if (dto.syncSharedAsset !== false) {
      if (service.sharedAssetId && !accommodation.sharedAssetId) {
        await prisma.accommodation.update({
          where: { id: accommodationId },
          data: { sharedAssetId: service.sharedAssetId },
        });
      } else if (accommodation.sharedAssetId && !service.sharedAssetId) {
        await prisma.service.update({
          where: { id: serviceId },
          data: { sharedAssetId: accommodation.sharedAssetId },
        });
      }
    }

    return await prisma.accommodationService.upsert({
      where: {
        accommodationId_serviceId: {
          accommodationId,
          serviceId,
        },
      },
      create: {
        accommodationId,
        serviceId,
        specialPrice: dto.specialPrice,
        isFreeWithStay: dto.isFreeWithStay ?? false,
        isExclusiveToGuests: dto.isExclusiveToGuests ?? false,
        isUnlimitedTime: dto.isUnlimitedTime ?? false,
        usageRules: dto.usageRules,
        defaultReadyTime: dto.defaultReadyTime ?? '18:00',
      },
      update: {
        specialPrice: dto.specialPrice,
        isFreeWithStay: dto.isFreeWithStay,
        isExclusiveToGuests: dto.isExclusiveToGuests,
        isUnlimitedTime: dto.isUnlimitedTime,
        usageRules: dto.usageRules,
        defaultReadyTime: dto.defaultReadyTime,
      },
      include: {
        service: true,
        accommodation: true,
      },
    });
  }

  // 2. Отримати всі прив'язані послуги для житла
  async findAllByAccommodation(accommodationId: string, userId: string, role: Role) {
    const accommodation = await prisma.accommodation.findUnique({
      where: { id: accommodationId },
      include: { location: true },
    });

    if (!accommodation) {
      throw new NotFoundException(`Житло з ID ${accommodationId} не знайдено`);
    }

    if (accommodation.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього житла');
    }

    return await prisma.accommodationService.findMany({
      where: { accommodationId },
      include: {
        service: {
          include: {
            options: true,
          },
        },
      },
    });
  }

  // 3. Оновити налаштування зв'язку
  async update(id: string, dto: UpdateLinkDto, userId: string, role: Role) {
    const link = await prisma.accommodationService.findUnique({
      where: { id },
      include: { accommodation: { include: { location: true } } },
    });

    if (!link) {
      throw new NotFoundException(`Звʼязок з ID ${id} не знайдено`);
    }

    if (link.accommodation.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього звʼязку');
    }

    const { syncSharedAsset: _ignore, ...updateData } = dto;

    return await prisma.accommodationService.update({
      where: { id },
      data: updateData,
      include: {
        service: true,
      },
    });
  }

  // 4. Видалити зв'язок
  async unlink(id: string, userId: string, role: Role) {
    const link = await prisma.accommodationService.findUnique({
      where: { id },
      include: { accommodation: { include: { location: true } } },
    });

    if (!link) {
      throw new NotFoundException(`Звʼязок з ID ${id} не знайдено`);
    }

    if (link.accommodation.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього звʼязку');
    }

    return await prisma.accommodationService.delete({
      where: { id },
    });
  }
}

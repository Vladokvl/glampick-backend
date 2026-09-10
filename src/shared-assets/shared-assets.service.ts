import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CreateSharedAssetDto } from './dto/create-shared-asset.dto';
import { UpdateSharedAssetDto } from './dto/update-shared-asset.dto';
import { LocationsService } from '@/locations/locations.service';
import { Role } from '@/generated/prisma/enums';

@Injectable()
export class SharedAssetsService {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Створити спільний ресурс для локації
  async create(locationId: string, dto: CreateSharedAssetDto, userId: string, role: Role) {
    // Перевіряємо, що локація існує і належить користувачу
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.sharedAsset.create({
      data: {
        locationId,
        name: dto.name,
      },
    });
  }

  // 2. Отримати всі спільні ресурси локації
  async findAllByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.sharedAsset.findMany({
      where: { locationId },
      include: {
        accommodations: { select: { id: true, name: true } },
        services: { select: { id: true, name: true } },
      },
    });
  }

  // 3. Отримати конкретний ресурс за ID
  async findOne(id: string, userId: string, role: Role) {
    const asset = await prisma.sharedAsset.findUnique({
      where: { id },
      include: {
        location: { select: { id: true, ownerId: true } },
        accommodations: { select: { id: true, name: true } },
        services: { select: { id: true, name: true } },
      },
    });

    if (!asset) {
      throw new NotFoundException(`Спільний ресурс із ID ${id} не знайдено`);
    }

    if (asset.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього ресурсу');
    }

    return asset;
  }

  // 4. Оновити спільний ресурс
  async update(id: string, dto: UpdateSharedAssetDto, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    return await prisma.sharedAsset.update({
      where: { id },
      data: dto,
    });
  }

  // 5. Видалити спільний ресурс
  async remove(id: string, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    return await prisma.sharedAsset.delete({
      where: { id },
    });
  }
}

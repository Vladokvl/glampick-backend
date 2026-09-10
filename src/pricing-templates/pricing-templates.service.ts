import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CreatePricingTemplateDto } from './dto/create-pricing-template.dto';
import { UpdatePricingTemplateDto } from './dto/update-pricing-template.dto';
import { LocationsService } from '@/locations/locations.service';
import { Role } from '@/generated/prisma/enums';

@Injectable()
export class PricingTemplatesService {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Створити шаблон тарифу
  async create(locationId: string, dto: CreatePricingTemplateDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.pricingTemplate.create({
      data: {
        locationId,
        name: dto.name,
        pricePerNight: dto.pricePerNight,
        weekendPrice: dto.weekendPrice,
        capacityIncluded: dto.capacityIncluded ?? 2,
        extraGuestFee: dto.extraGuestFee ?? 0,
      },
    });
  }

  // 2. Отримати всі шаблони локації
  async findAllByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.pricingTemplate.findMany({
      where: { locationId },
      include: {
        accommodations: { select: { id: true, name: true } },
        services: { select: { id: true, name: true } },
        seasons: true,
      },
    });
  }

  // 3. Отримати конкретний шаблон
  async findOne(id: string, userId: string, role: Role) {
    const template = await prisma.pricingTemplate.findUnique({
      where: { id },
      include: {
        location: { select: { id: true, ownerId: true } },
        accommodations: { select: { id: true, name: true } },
        services: { select: { id: true, name: true } },
        seasons: true,
      },
    });

    if (!template) {
      throw new NotFoundException(`Шаблон тарифу з ID ${id} не знайдено`);
    }

    if (template.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього шаблону');
    }

    return template;
  }

  // 4. Оновити шаблон
  async update(id: string, dto: UpdatePricingTemplateDto, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    return await prisma.pricingTemplate.update({
      where: { id },
      data: dto,
    });
  }

  // 5. Видалити шаблон
  async remove(id: string, userId: string, role: Role) {
    await this.findOne(id, userId, role);

    return await prisma.pricingTemplate.delete({
      where: { id },
    });
  }
}

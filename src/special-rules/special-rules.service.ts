import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CreateSeasonalRateDto } from './dto/create-seasonal-rate.dto';
import { CreateDiscountRuleDto } from './dto/create-discount-rule.dto';
import { CreateBlackoutDateDto } from './dto/create-blackout-date.dto';
import { LocationsService } from '@/locations/locations.service';
import { Role } from '@/generated/prisma/enums';

@Injectable()
export class SpecialRulesService {
  constructor(private readonly locationsService: LocationsService) {}

  // ─── 1. Сезони та Святкові періоди ───────────────────────

  async createSeasonalRate(locationId: string, dto: CreateSeasonalRateDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (start >= end) {
      throw new BadRequestException('Початкова дата повинна бути раніше за кінцеву');
    }

    return await prisma.seasonalRate.create({
      data: {
        name: dto.name,
        templateId: dto.templateId,
        accommodationId: dto.accommodationId,
        serviceId: dto.serviceId,
        startDate: start,
        endDate: end,
        pricePerNight: dto.pricePerNight,
        weekendPrice: dto.weekendPrice,
        minStayNights: dto.minStayNights ?? 1,
      },
    });
  }

  async findSeasonalRatesByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.seasonalRate.findMany({
      where: {
        OR: [
          { template: { locationId } },
          { accommodation: { locationId } },
          { service: { locationId } },
        ],
      },
      include: {
        template: { select: { id: true, name: true } },
        accommodation: { select: { id: true, name: true } },
        service: { select: { id: true, name: true } },
      },
      orderBy: { startDate: 'asc' },
    });
  }

  async deleteSeasonalRate(id: string, userId: string, role: Role) {
    const rate = await prisma.seasonalRate.findUnique({
      where: { id },
      include: {
        template: { include: { location: true } },
        accommodation: { include: { location: true } },
        service: { include: { location: true } },
      },
    });

    if (!rate) {
      throw new NotFoundException(`Сезонний тариф з ID ${id} не знайдено`);
    }

    const ownerId =
      rate.template?.location.ownerId ||
      rate.accommodation?.location.ownerId ||
      rate.service?.location.ownerId;

    if (ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього тарифу');
    }

    return await prisma.seasonalRate.delete({
      where: { id },
    });
  }

  // ─── 2. Автоматичні знижки ───────────────────────────────

  async createDiscountRule(locationId: string, dto: CreateDiscountRuleDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.discountRule.create({
      data: {
        locationId,
        name: dto.name,
        type: dto.type,
        discountPercent: dto.discountPercent,
        thresholdValue: dto.thresholdValue,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async findDiscountRulesByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.discountRule.findMany({
      where: { locationId },
      orderBy: { thresholdValue: 'asc' },
    });
  }

  async deleteDiscountRule(id: string, userId: string, role: Role) {
    const rule = await prisma.discountRule.findUnique({
      where: { id },
      include: { location: true },
    });

    if (!rule) {
      throw new NotFoundException(`Правило знижки з ID ${id} не знайдено`);
    }

    if (rule.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього правила');
    }

    return await prisma.discountRule.delete({
      where: { id },
    });
  }

  // ─── 3. Закриття дат на ремонт ───────────────────────────

  async createBlackoutDate(locationId: string, dto: CreateBlackoutDateDto, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (start >= end) {
      throw new BadRequestException('Початкова дата повинна бути раніше за кінцеву');
    }

    return await prisma.blackoutDate.create({
      data: {
        locationId,
        reason: dto.reason,
        startDate: start,
        endDate: end,
        accommodationId: dto.accommodationId,
        serviceId: dto.serviceId,
      },
    });
  }

  async findBlackoutDatesByLocation(locationId: string, userId: string, role: Role) {
    await this.locationsService.findOne(locationId, userId, role);

    return await prisma.blackoutDate.findMany({
      where: { locationId },
      include: {
        accommodation: { select: { id: true, name: true } },
        service: { select: { id: true, name: true } },
      },
      orderBy: { startDate: 'asc' },
    });
  }

  async deleteBlackoutDate(id: string, userId: string, role: Role) {
    const blackout = await prisma.blackoutDate.findUnique({
      where: { id },
      include: { location: true },
    });

    if (!blackout) {
      throw new NotFoundException(`Запис закриття дат з ID ${id} не знайдено`);
    }

    if (blackout.location.ownerId !== userId && role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цього запису');
    }

    return await prisma.blackoutDate.delete({
      where: { id },
    });
  }
}

import { Controller, Get, Post, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { SpecialRulesService } from './special-rules.service';
import { CreateSeasonalRateDto } from './dto/create-seasonal-rate.dto';
import { CreateDiscountRuleDto } from './dto/create-discount-rule.dto';
import { CreateBlackoutDateDto } from './dto/create-blackout-date.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller()
export class SpecialRulesController {
  constructor(private readonly specialRulesService: SpecialRulesService) {}

  // ─── Сезони ─────────────────────────────────────────────

  @Post('locations/:locationId/seasonal-rates')
  createSeasonalRate(
    @Param('locationId') locationId: string,
    @Body() dto: CreateSeasonalRateDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.createSeasonalRate(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/seasonal-rates')
  findSeasonalRatesByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.findSeasonalRatesByLocation(locationId, userId, role);
  }

  @Delete('seasonal-rates/:id')
  deleteSeasonalRate(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.deleteSeasonalRate(id, userId, role);
  }

  // ─── Знижки ─────────────────────────────────────────────

  @Post('locations/:locationId/discounts')
  createDiscountRule(
    @Param('locationId') locationId: string,
    @Body() dto: CreateDiscountRuleDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.createDiscountRule(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/discounts')
  findDiscountsByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.findDiscountRulesByLocation(locationId, userId, role);
  }

  @Delete('discounts/:id')
  deleteDiscountRule(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.deleteDiscountRule(id, userId, role);
  }

  // ─── Закриття дат ───────────────────────────────────────

  @Post('locations/:locationId/blackout-dates')
  createBlackoutDate(
    @Param('locationId') locationId: string,
    @Body() dto: CreateBlackoutDateDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.createBlackoutDate(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/blackout-dates')
  findBlackoutDatesByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.findBlackoutDatesByLocation(locationId, userId, role);
  }

  @Delete('blackout-dates/:id')
  deleteBlackoutDate(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.specialRulesService.deleteBlackoutDate(id, userId, role);
  }
}

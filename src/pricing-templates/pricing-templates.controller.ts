import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { PricingTemplatesService } from './pricing-templates.service';
import { CreatePricingTemplateDto } from './dto/create-pricing-template.dto';
import { UpdatePricingTemplateDto } from './dto/update-pricing-template.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller()
export class PricingTemplatesController {
  constructor(private readonly pricingTemplatesService: PricingTemplatesService) {}

  @Post('locations/:locationId/pricing-templates')
  create(
    @Param('locationId') locationId: string,
    @Body() dto: CreatePricingTemplateDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.pricingTemplatesService.create(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/pricing-templates')
  findAllByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.pricingTemplatesService.findAllByLocation(locationId, userId, role);
  }

  @Get('pricing-templates/:id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.pricingTemplatesService.findOne(id, userId, role);
  }

  @Patch('pricing-templates/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePricingTemplateDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.pricingTemplatesService.update(id, dto, userId, role);
  }

  @Delete('pricing-templates/:id')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.pricingTemplatesService.remove(id, userId, role);
  }
}

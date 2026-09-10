import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { ServicesService } from './services.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { CreateServiceOptionDto } from './dto/create-service-option.dto';
import { UpdateServiceOptionDto } from './dto/update-service-option.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard)
@Controller()
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Post('locations/:locationId/services')
  create(
    @Param('locationId') locationId: string,
    @Body() dto: CreateServiceDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.create(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/services')
  findAllByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.findAllByLocation(locationId, userId, role);
  }

  @Get('services/:id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.findOne(id, userId, role);
  }

  @Patch('services/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.update(id, dto, userId, role);
  }

  @Delete('services/:id')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.remove(id, userId, role);
  }

  // ─── Опції послуги ─────────────────────────────

  @Post('services/:serviceId/options')
  addOption(
    @Param('serviceId') serviceId: string,
    @Body() dto: CreateServiceOptionDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.addOption(serviceId, dto, userId, role);
  }

  @Patch('services/options/:optionId')
  updateOption(
    @Param('optionId') optionId: string,
    @Body() dto: UpdateServiceOptionDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.updateOption(optionId, dto, userId, role);
  }

  @Delete('services/options/:optionId')
  removeOption(
    @Param('optionId') optionId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.servicesService.removeOption(optionId, userId, role);
  }
}

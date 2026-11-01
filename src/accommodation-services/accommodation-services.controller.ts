import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { AccommodationServicesService } from './accommodation-services.service';
import { LinkServiceDto } from './dto/link-service.dto';
import { UpdateLinkDto } from './dto/update-link.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller()
export class AccommodationServicesController {
  constructor(private readonly accommodationServicesService: AccommodationServicesService) {}

  @Post('accommodations/:accommodationId/services/:serviceId')
  link(
    @Param('accommodationId') accommodationId: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: LinkServiceDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationServicesService.link(accommodationId, serviceId, dto, userId, role);
  }

  @Get('accommodations/:accommodationId/services')
  findAllByAccommodation(
    @Param('accommodationId') accommodationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationServicesService.findAllByAccommodation(accommodationId, userId, role);
  }

  @Patch('accommodation-services/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateLinkDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationServicesService.update(id, dto, userId, role);
  }

  @Delete('accommodation-services/:id')
  unlink(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationServicesService.unlink(id, userId, role);
  }
}

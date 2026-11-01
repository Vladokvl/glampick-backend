import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { AccommodationsService } from './accommodations.service';
import { CreateAccommodationDto } from './dto/create-accommodation.dto';
import { UpdateAccommodationDto } from './dto/update-accommodation.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller()
export class AccommodationsController {
  constructor(private readonly accommodationsService: AccommodationsService) {}

  @Post('locations/:locationId/accommodations')
  create(
    @Param('locationId') locationId: string,
    @Body() dto: CreateAccommodationDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationsService.create(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/accommodations')
  findAllByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationsService.findAllByLocation(locationId, userId, role);
  }

  @Get('accommodations/:id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationsService.findOne(id, userId, role);
  }

  @Patch('accommodations/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAccommodationDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationsService.update(id, dto, userId, role);
  }

  @Delete('accommodations/:id')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.accommodationsService.remove(id, userId, role);
  }
}

import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { SharedAssetsService } from './shared-assets.service';
import { CreateSharedAssetDto } from './dto/create-shared-asset.dto';
import { UpdateSharedAssetDto } from './dto/update-shared-asset.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller()
export class SharedAssetsController {
  constructor(private readonly sharedAssetsService: SharedAssetsService) {}

  @Post('locations/:locationId/shared-assets')
  create(
    @Param('locationId') locationId: string,
    @Body() dto: CreateSharedAssetDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.sharedAssetsService.create(locationId, dto, userId, role);
  }

  @Get('locations/:locationId/shared-assets')
  findAllByLocation(
    @Param('locationId') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.sharedAssetsService.findAllByLocation(locationId, userId, role);
  }

  @Get('shared-assets/:id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.sharedAssetsService.findOne(id, userId, role);
  }

  @Patch('shared-assets/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSharedAssetDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.sharedAssetsService.update(id, dto, userId, role);
  }

  @Delete('shared-assets/:id')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.sharedAssetsService.remove(id, userId, role);
  }
}

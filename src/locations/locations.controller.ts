import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { LocationsService } from './locations.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard, RolesGuard)
@Roles(Role.HOST, Role.SUPER_ADMIN)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Створити нову локацію (автоматично призначає поточного користувача власником)
  @Post()
  create(@Body() createLocationDto: CreateLocationDto, @CurrentUser('sub') userId: string) {
    return this.locationsService.create(createLocationDto, userId);
  }

  // 2. Отримати мої локації (якщо SUPER_ADMIN — усі, якщо HOST — тільки свої)
  @Get()
  findAll(@CurrentUser('sub') userId: string, @CurrentUser('role') role: Role) {
    return this.locationsService.findAllForUser(userId, role);
  }

  // 3. Отримати конкретну локацію
  @Get(':id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.locationsService.findOne(id, userId, role);
  }

  // 4. Оновити локацію (тільки власник або SUPER_ADMIN)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateLocationDto: UpdateLocationDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.locationsService.update(id, updateLocationDto, userId, role);
  }

  // 5. Видалити локацію (тільки власник або SUPER_ADMIN)
  @Delete(':id')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.locationsService.remove(id, userId, role);
  }
}

import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { LocationsService } from './locations.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { AddStaffDto } from './dto/add-staff.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';

@UseGuards(AuthGuard)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  // 1. Створити нову локацію (автоматично призначає поточного користувача власником)
  @Post()
  create(
    @Body() createLocationDto: CreateLocationDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.locationsService.create(createLocationDto, userId);
  }

  // 2. Отримати мої локації (якщо SUPER_ADMIN — усі, якщо HOST/Staff — тільки ті, де має доступ)
  @Get()
  findAll(
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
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

  // 4. Додати або змінити роль працівника в моїй локації (тільки для власника або SUPER_ADMIN)
  @Post(':id/staff')
  addStaff(
    @Param('id') locationId: string,
    @Body() addStaffDto: AddStaffDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.locationsService.addStaff(locationId, addStaffDto, userId, role);
  }

  // 5. Подивитися персонал моєї локації (для власника або менеджера)
  @Get(':id/staff')
  getStaff(
    @Param('id') locationId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.locationsService.getStaff(locationId, userId, role);
  }

  // 6. Видалити працівника з локації
  @Delete(':id/staff/:userId')
  removeStaff(
    @Param('id') locationId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser('sub') currentUserId: string,
    @CurrentUser('role') role: Role,
  ) {
    return this.locationsService.removeStaff(
      locationId,
      targetUserId,
      currentUserId,
      role,
    );
  }
}


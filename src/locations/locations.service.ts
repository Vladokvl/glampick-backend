import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { UsersService } from '@/users/users.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { AddStaffDto } from './dto/add-staff.dto';
import { Role } from '@/generated/prisma/enums';

@Injectable()
export class LocationsService {
  constructor(private readonly usersService: UsersService) {}

  // 1. Створити нову локацію (прив'язується до поточного юзера-власника)
  async create(createLocationDto: CreateLocationDto, ownerId: string) {
    return await prisma.location.create({
      data: {
        ...createLocationDto,
        ownerId,
      },
    });
  }

  // 2. Отримати всі локації, до яких поточний юзер має стосунок (як власник або як персонал)
  async findAllForUser(userId: string, userRole: Role) {
    if (userRole === Role.SUPER_ADMIN) {
      return await prisma.location.findMany({
        include: {
          owner: {
            select: { id: true, name: true, email: true },
          },
        },
      });
    }

    return await prisma.location.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { staff: { some: { userId } } },
        ],
      },
      include: {
        staff: {
          where: { userId },
          select: { role: true },
        },
      },
    });
  }

  // 3. Отримати одну локацію (з перевіркою прав доступу)
  async findOne(id: string, userId: string, userRole: Role) {
    const location = await prisma.location.findUnique({
      where: { id },
      include: {
        staff: {
          select: { userId: true, role: true },
        },
      },
    });

    if (!location) {
      throw new NotFoundException(`Локацію з id ${id} не знайдено`);
    }

    const isOwner = location.ownerId === userId;
    const isSuperAdmin = userRole === Role.SUPER_ADMIN;
    const isStaff = location.staff.some((s) => s.userId === userId);

    if (!isOwner && !isSuperAdmin && !isStaff) {
      throw new ForbiddenException('У вас немає доступу до цієї локації');
    }

    return location;
  }

  // 4. Додати або оновити роль працівника в локації
  async addStaff(
    locationId: string,
    addStaffDto: AddStaffDto,
    currentUserId: string,
    currentUserRole: Role,
  ) {
    // Перевіряємо локацію
    const location = await prisma.location.findUnique({
      where: { id: locationId },
    });

    if (!location) {
      throw new NotFoundException(`Локацію з id ${locationId} не знайдено`);
    }

    // Тільки власник або супер-адмін можуть призначати персонал
    if (location.ownerId !== currentUserId && currentUserRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Тільки власник локації може керувати персоналом');
    }

    // Шукаємо користувача за email
    const targetUser = await this.usersService.findByEmail(addStaffDto.email);
    if (!targetUser) {
      throw new NotFoundException(
        `Користувача з email ${addStaffDto.email} не знайдено. Спочатку зареєструйте його.`,
      );
    }

    // Власник не може призначити самого себе персоналом
    if (targetUser.id === location.ownerId) {
      throw new ConflictException('Власник вже має повний доступ до своєї локації');
    }

    // Додаємо або оновлюємо роль працівника
    return await prisma.locationStaff.upsert({
      where: {
        locationId_userId: {
          locationId,
          userId: targetUser.id,
        },
      },
      create: {
        locationId,
        userId: targetUser.id,
        role: addStaffDto.role,
      },
      update: {
        role: addStaffDto.role,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  // 5. Отримати список персоналу локації
  async getStaff(locationId: string, currentUserId: string, currentUserRole: Role) {
    const location = await prisma.location.findUnique({
      where: { id: locationId },
      include: {
        staff: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!location) {
      throw new NotFoundException(`Локацію з id ${locationId} не знайдено`);
    }

    const isOwner = location.ownerId === currentUserId;
    const isSuperAdmin = currentUserRole === Role.SUPER_ADMIN;
    const isManager = location.staff.some(
      (s) => s.userId === currentUserId && s.role === 'MANAGER',
    );

    if (!isOwner && !isSuperAdmin && !isManager) {
      throw new ForbiddenException('У вас немає прав переглядати персонал цієї локації');
    }

    return location.staff;
  }

  // 6. Видалити працівника з локації
  async removeStaff(
    locationId: string,
    targetUserId: string,
    currentUserId: string,
    currentUserRole: Role,
  ) {
    const location = await prisma.location.findUnique({
      where: { id: locationId },
    });

    if (!location) {
      throw new NotFoundException(`Локацію з id ${locationId} не знайдено`);
    }

    if (location.ownerId !== currentUserId && currentUserRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Тільки власник локації може видаляти персонал');
    }

    return await prisma.locationStaff.delete({
      where: {
        locationId_userId: {
          locationId,
          userId: targetUserId,
        },
      },
    });
  }
}

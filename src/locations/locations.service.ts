import { Injectable, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { Role } from '@/generated/prisma/enums';

@Injectable()
export class LocationsService {
  async create(createLocationDto: CreateLocationDto, ownerId: string) {
    return await prisma.location.create({
      data: {
        ...createLocationDto,
        ownerId,
      },
    });
  }

  async findAllForUser(userId: string, userRole: Role) {
    if (userRole === Role.SUPER_ADMIN) {
      return await prisma.location.findMany({
        include: {
          owner: {
            select: { id: true, name: true, email: true },
          },
          _count: {
            select: { accommodations: true, services: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return await prisma.location.findMany({
      where: {
        ownerId: userId,
      },
      include: {
        _count: {
          select: { accommodations: true, services: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // 3. Отримати конкретну локацію (перевірка власності)
  async findOne(id: string, userId: string, userRole: Role) {
    const location = await prisma.location.findUnique({
      where: { id },
      include: {
        owner: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    if (!location) {
      throw new NotFoundException(`Локацію з id ${id} не знайдено`);
    }

    if (location.ownerId !== userId && userRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('У вас немає доступу до цієї локації');
    }

    return location;
  }

  // 4. Оновити локацію (тільки власник або SUPER_ADMIN)
  async update(id: string, updateLocationDto: UpdateLocationDto, userId: string, userRole: Role) {
    await this.findOne(id, userId, userRole);

    return await prisma.location.update({
      where: { id },
      data: updateLocationDto,
    });
  }

  // 5. Видалити локацію (тільки власник або SUPER_ADMIN)
  async remove(id: string, userId: string, userRole: Role) {
    await this.findOne(id, userId, userRole);

    // Перевірка активних або підтверджених бронювань
    const activeOrdersCount = await prisma.order.count({
      where: {
        locationId: id,
        status: { in: ['CONFIRMED', 'PENDING_PAYMENT', 'PENDING_CONFIRMATION'] },
      },
    });

    if (activeOrdersCount > 0) {
      throw new ConflictException(
        `Неможливо видалити локацію: знайдено ${activeOrdersCount} активних або підтверджених бронювань. Переведіть локацію в архів.`,
      );
    }

    // Якщо є завершені або історичні замовлення, архівуємо замість фізичного видалення
    const anyOrdersCount = await prisma.order.count({
      where: { locationId: id },
    });

    if (anyOrdersCount > 0) {
      return await prisma.location.update({
        where: { id },
        data: {
          isArchived: true,
          isPublished: false,
        },
      });
    }

    return await prisma.location.delete({
      where: { id },
    });
  }
}

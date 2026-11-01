import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { prisma } from '@/lib/prisma';
import * as bcrypt from 'bcryptjs';
import { SafeUserEntity } from './entities/user.entity';

@Injectable()
export class UsersService {
  async create(dto: CreateUserDto) {
    const { password, email, ...rest } = dto;
    const userExist = await prisma.user.findUnique({
      where: { email },
    });

    if (userExist) {
      throw new ConflictException('Користувач із таким email уже існує');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = {
      ...rest,
      email,
      passwordHash,
      subscriptionExpiresAt: rest.subscriptionExpiresAt ? new Date(rest.subscriptionExpiresAt) : undefined,
    };
    const returnedUser = await prisma.user.create({
      data: newUser,
      omit: {
        passwordHash: true,
      },
    });

    return returnedUser as SafeUserEntity;
  }

  async findAll() {
    const users = await prisma.user.findMany({
      omit: {
        passwordHash: true,
      },
    });

    return users;
  }

  async findOne(id: string) {
    const foundUser = await prisma.user.findFirst({
      where: { id },
      omit: {
        passwordHash: true,
      },
    });

    if (!foundUser) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return foundUser as SafeUserEntity;
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    const userExist = await this.findOne(id);

    const { password, ...dataToUpdate } = updateUserDto;
    const data: any = { ...dataToUpdate };

    if (password) {
      data.passwordHash = await bcrypt.hash(password, 10);
    }
    if (dataToUpdate.subscriptionExpiresAt) {
      data.subscriptionExpiresAt = new Date(dataToUpdate.subscriptionExpiresAt);
    }
    if (dataToUpdate.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: dataToUpdate.email },
      });
      if (emailTaken && emailTaken.id !== id) {
        throw new ConflictException('Цей email уже зайнятий іншим користувачем');
      }
    }
    const updatedUser = await prisma.user.update({
      where: { id },
      data,
      omit: {
        passwordHash: true,
      },
    });

    return updatedUser as SafeUserEntity;
  }

  async remove(id: string) {
    await this.findOne(id);

    // Перевірка наявності активних або збережених замовлень у користувача або його локаціях
    const activeOrders = await prisma.order.count({
      where: {
        OR: [
          { userId: id },
          { location: { ownerId: id } },
        ],
        status: { in: ['CONFIRMED', 'PENDING_PAYMENT', 'PENDING_CONFIRMATION'] },
      },
    });

    if (activeOrders > 0) {
      throw new ConflictException(
        `Неможливо видалити користувача: знайдено ${activeOrders} активних бронювань.`,
      );
    }

    const anyOrders = await prisma.order.count({
      where: {
        OR: [
          { userId: id },
          { location: { ownerId: id } },
        ],
      },
    });

    if (anyOrders > 0) {
      throw new ConflictException(
        'Неможливо видалити користувача через наявність зафіксованої історії замовлень. Будь ласка, відкличте його активні сесії.',
      );
    }

    const deletedUser = await prisma.user.delete({
      where: { id },
      omit: { passwordHash: true },
    });

    return deletedUser;
  }

  async findByEmail(email: string) {
    return await prisma.user.findUnique({
      where: { email },
    });
  }
}

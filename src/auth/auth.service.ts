import { SafeUserEntity } from '@/users/entities/user.entity';
import { UsersService } from '@/users/users.service';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthUserDto } from './dto/auth-user.dto';
import { CreateUserDto } from '@/users/dto/create-user.dto';
import { prisma } from '@/lib/prisma';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async login({ email, password }: AuthUserDto) {
    const userFound = await this.usersService.findByEmail(email);

    if (!userFound) {
      throw new UnauthorizedException('wrong email or password');
    }

    const passwordTest = await bcrypt.compare(password, userFound.passwordHash);

    if (!passwordTest) {
      throw new UnauthorizedException('wrong email or password');
    }

    const payload = { sub: userFound.id, email: userFound.email, role: userFound.role };

    const accessToken = await this.jwtService.signAsync(payload);

    const { passwordHash, ...userToReturn } = userFound;

    return {
      accessToken: accessToken,
      user: userToReturn as SafeUserEntity,
    };
  }

  async register(registerDto: CreateUserDto) {
    const createdUser = await this.usersService.create(registerDto);

    const payload = { sub: createdUser.id, email: createdUser.email, role: createdUser.role };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken: accessToken,
      user: createdUser as SafeUserEntity,
    };
  }
}

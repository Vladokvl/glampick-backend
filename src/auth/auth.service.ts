import { SafeUserEntity } from '@/users/entities/user.entity';
import { UsersService } from '@/users/users.service';
import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { NotificationsService } from '@/notifications/notifications.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { AuthUserDto } from './dto/auth-user.dto';
import { RegisterUserDto } from './dto/register-user.dto';
import { Role, SubscriptionTier } from '@/generated/prisma/enums';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { prisma } from '@/lib/prisma';

export interface ClientMetadata {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private generateRefreshToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  private async createSession(userId: string, metadata?: ClientMetadata): Promise<string> {
    const rawRefreshToken = this.generateRefreshToken();
    const refreshTokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 днів

    await prisma.session.create({
      data: {
        userId,
        refreshTokenHash,
        ipAddress: metadata?.ipAddress,
        userAgent: metadata?.userAgent,
        expiresAt,
      },
    });

    return rawRefreshToken;
  }

  async login({ email, password }: AuthUserDto, metadata?: ClientMetadata) {
    const userFound = await this.usersService.findByEmail(email);

    if (!userFound) {
      throw new UnauthorizedException('Невірний email або пароль');
    }

    const passwordTest = await bcrypt.compare(password, userFound.passwordHash);

    if (!passwordTest) {
      throw new UnauthorizedException('Невірний email або пароль');
    }

    const payload = { sub: userFound.id, email: userFound.email, role: userFound.role };
    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = await this.createSession(userFound.id, metadata);

    const { passwordHash, ...userToReturn } = userFound;

    return {
      accessToken,
      refreshToken,
      user: userToReturn as SafeUserEntity,
    };
  }

  async register(registerDto: RegisterUserDto, metadata?: ClientMetadata) {
    const createdUser = await this.usersService.create({
      ...registerDto,
      role: Role.HOST,
      subscriptionTier: SubscriptionTier.FREE,
      subscriptionExpiresAt: undefined,
    });

    const payload = { sub: createdUser.id, email: createdUser.email, role: createdUser.role };
    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = await this.createSession(createdUser.id, metadata);

    return {
      accessToken,
      refreshToken,
      user: createdUser as SafeUserEntity,
    };
  }

  async refreshToken(dto: RefreshTokenDto, metadata?: ClientMetadata) {
    const refreshTokenHash = this.hashToken(dto.refreshToken);

    const session = await prisma.session.findUnique({
      where: { refreshTokenHash },
      include: { user: true },
    });

    if (!session || session.isRevoked || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Недійсний або прострочений Refresh токен');
    }

    // Ротація Refresh токена для захисту від перехоплення
    const newRefreshToken = this.generateRefreshToken();
    const newRefreshTokenHash = this.hashToken(newRefreshToken);
    const newExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await prisma.session.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        ipAddress: metadata?.ipAddress ?? session.ipAddress,
        userAgent: metadata?.userAgent ?? session.userAgent,
        expiresAt: newExpiresAt,
      },
    });

    const payload = { sub: session.user.id, email: session.user.email, role: session.user.role };
    const accessToken = await this.jwtService.signAsync(payload);
    const { passwordHash, ...userToReturn } = session.user;

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: userToReturn as SafeUserEntity,
    };
  }

  async getMe(userId: string): Promise<SafeUserEntity> {
    return this.usersService.findOne(userId);
  }

  async logout(dto: RefreshTokenDto) {
    const refreshTokenHash = this.hashToken(dto.refreshToken);

    await prisma.session.updateMany({
      where: { refreshTokenHash },
      data: { isRevoked: true },
    });

    return { message: 'Успішний вихід із системи' };
  }

  async logoutAll(userId: string) {
    await prisma.session.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });

    return { message: 'Усі активні сесії користувача відкликано' };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    if (!user) {
      return {
        success: true,
        message: 'Якщо обліковий запис із цією адресою існує, ми надіслали інструкції для скидання пароля.',
      };
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.passwordResetToken.create({
      data: {
        token,
        userId: user.id,
        expiresAt,
      },
    });

    const frontendUrl = process.env.FRONTEND_URL || 'https://glampick.zhovtok.work';
    const resetLink = `${frontendUrl}/reset-password?token=${token}`;

    void this.notificationsService.sendPasswordReset(user.email, resetLink, user.name || undefined);

    return {
      success: true,
      message: 'Якщо обліковий запис із цією адресою існує, ми надіслали інструкції для скидання пароля.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { token: dto.token },
      include: { user: true },
    });

    if (!resetRecord || resetRecord.expiresAt < new Date()) {
      throw new BadRequestException('Посилання для зміни пароля недійсне або термін його дії минув.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      }),
      prisma.passwordResetToken.delete({
        where: { id: resetRecord.id },
      }),
      prisma.session.updateMany({
        where: { userId: resetRecord.userId, isRevoked: false },
        data: { isRevoked: true },
      }),
    ]);

    return {
      success: true,
      message: 'Пароль успішно змінено. Тепер ви можете увійти з новим паролем.',
    };
  }
}

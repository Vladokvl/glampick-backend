import { AuthService } from './auth.service';
import { UsersService } from '@/users/users.service';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { Role, SubscriptionTier } from '@/generated/prisma/enums';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    session: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let usersService: jest.Mocked<Partial<UsersService>>;
  let jwtService: jest.Mocked<Partial<JwtService>>;

  const mockUser = {
    id: 'user-1',
    email: 'host@glampick.com',
    passwordHash: 'hashed_password',
    name: 'Host User',
    phone: '+380951112233',
    role: Role.HOST,
    subscriptionTier: SubscriptionTier.STANDARD,
    subscriptionExpiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    usersService = {
      findByEmail: jest.fn(),
      create: jest.fn(),
    };

    jwtService = {
      signAsync: jest.fn().mockResolvedValue('mock-access-token-3h'),
    };

    const notificationsService = {
      sendPasswordReset: jest.fn().mockResolvedValue(true),
    };

    service = new AuthService(
      usersService as UsersService,
      jwtService as JwtService,
      notificationsService as any,
    );

    jest.clearAllMocks();
  });

  describe('login', () => {
    it('should authenticate user and return access & refresh tokens with session', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 'sess-1' });

      const result = await service.login({
        email: 'host@glampick.com',
        password: 'correct_password',
      });

      expect(result.accessToken).toBe('mock-access-token-3h');
      expect(typeof result.refreshToken).toBe('string');
      expect(result.refreshToken.length).toBe(64); // 32 bytes hex
      expect(result.user.email).toBe('host@glampick.com');
      expect((result.user as any).passwordHash).toBeUndefined();
      expect(prisma.session.create).toHaveBeenCalledTimes(1);
    });

    it('should throw UnauthorizedException on wrong password', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({ email: 'host@glampick.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('register', () => {
    it('should force role to HOST and tier to FREE', async () => {
      (usersService.create as jest.Mock).mockResolvedValue(mockUser);
      (prisma.session.create as jest.Mock).mockResolvedValue({ id: 'sess-1' });

      const result = await service.register({
        email: 'newhost@glampick.ua',
        password: 'Password123!',
        name: 'New Host',
      });

      expect(usersService.create).toHaveBeenCalledWith({
        email: 'newhost@glampick.ua',
        password: 'Password123!',
        name: 'New Host',
        role: Role.HOST,
        subscriptionTier: SubscriptionTier.FREE,
        subscriptionExpiresAt: undefined,
      });
      expect(result.accessToken).toBe('mock-access-token-3h');
    });
  });

  describe('refreshToken', () => {
    it('should rotate refresh token and issue a new access token', async () => {
      (prisma.session.findUnique as jest.Mock).mockResolvedValue({
        id: 'sess-1',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000), // active
        user: mockUser,
      });
      (prisma.session.update as jest.Mock).mockResolvedValue({ id: 'sess-1' });

      const result = await service.refreshToken({
        refreshToken: 'valid-refresh-token',
      });

      expect(result.accessToken).toBe('mock-access-token-3h');
      expect(result.refreshToken).toBeDefined();
      expect(prisma.session.update).toHaveBeenCalledTimes(1);
    });

    it('should throw UnauthorizedException if session is revoked or expired', async () => {
      (prisma.session.findUnique as jest.Mock).mockResolvedValue({
        id: 'sess-1',
        isRevoked: true,
        expiresAt: new Date(Date.now() + 100000),
        user: mockUser,
      });

      await expect(
        service.refreshToken({ refreshToken: 'revoked-token' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should mark session as revoked', async () => {
      (prisma.session.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const result = await service.logout({ refreshToken: 'active-token' });
      expect(result.message).toBe('Успішний вихід із системи');
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: expect.any(Object),
        data: { isRevoked: true },
      });
    });
  });

  describe('logoutAll', () => {
    it('should mark all user sessions as revoked', async () => {
      (prisma.session.updateMany as jest.Mock).mockResolvedValue({ count: 3 });

      const result = await service.logoutAll('user-1');
      expect(result.message).toBe('Усі активні сесії користувача відкликано');
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', isRevoked: false },
        data: { isRevoked: true },
      });
    });
  });
});

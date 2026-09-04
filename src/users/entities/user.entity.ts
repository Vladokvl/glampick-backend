import { User } from '@/generated/prisma/client';

export type UserEntity = User;

export type SafeUserEntity = Omit<User, 'passwordHash'>;

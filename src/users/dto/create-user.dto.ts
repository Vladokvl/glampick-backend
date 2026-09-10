import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { Role, SubscriptionTier } from '@/generated/prisma/enums';

export class CreateUserDto {
  @IsEmail({}, { message: 'wrond Email format' })
  @IsNotEmpty({ message: 'Email should not be empty' })
  email!: string;

  @IsString()
  @MinLength(6, { message: 'Password min length is 6' })
  password!: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(Role, { message: 'Невірна роль користувача' })
  @IsOptional()
  role?: Role;

  @IsEnum(SubscriptionTier, { message: 'Невірний тариф підписки' })
  @IsOptional()
  subscriptionTier?: SubscriptionTier;

  @IsDateString({}, { message: 'Невірний формат дати' })
  @IsOptional()
  subscriptionExpiresAt?: string;
}

import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateLocationDto {
  @IsString()
  @IsNotEmpty({ message: 'Назва локації обовʼязкова' })
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  images?: string[];

  @IsBoolean()
  @IsOptional()
  isPublished?: boolean;

  @IsString()
  @IsOptional()
  timezone?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsInt()
  @Min(0)
  @Max(23)
  @IsOptional()
  workStartHour?: number;

  @IsInt()
  @Min(0)
  @Max(23)
  @IsOptional()
  workEndHour?: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  maxDaysInAdvance?: number;

  @IsBoolean()
  @IsOptional()
  allowOnlineBooking?: boolean;

  @IsBoolean()
  @IsOptional()
  allowManualBooking?: boolean;

  @IsBoolean()
  @IsOptional()
  allowDeposit?: boolean;

  @IsInt()
  @Min(0)
  @Max(100)
  @IsOptional()
  depositPercent?: number;

  @IsString()
  @IsOptional()
  paymentMerchantToken?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  freeCancellationHours?: number;

  @IsString()
  @IsOptional()
  cancellationPolicyText?: string;
}

import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsArray,
  Min,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAccommodationDto {
  @IsString({ message: 'Назва повинна бути рядком' })
  @IsNotEmpty({ message: 'Назва обовʼязкова' })
  name: string;

  @IsOptional()
  @IsString({ message: 'Опис повинен бути рядком' })
  description?: string;

  @IsOptional()
  @IsArray({ message: 'Зображення повинні бути масивом' })
  @IsString({ each: true, message: 'Кожне зображення має бути рядком URL' })
  images?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Площа повинна бути числом' })
  @Min(1)
  area?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Кількість спалень повинна бути числом' })
  @Min(0)
  bedrooms?: number;

  @IsOptional()
  @IsString({ message: 'pricingTemplateId повинен бути рядком' })
  pricingTemplateId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна за ніч повинна бути числом' })
  @Min(0)
  pricePerNight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна у вихідні повинна бути числом' })
  @Min(0)
  weekendPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Базова місткість повинна бути числом' })
  @Min(1)
  capacityIncluded?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Максимальна місткість повинна бути числом' })
  @Min(1)
  capacityMax?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Доплата за гостя повинна бути числом' })
  @Min(0)
  extraGuestFee?: number;

  @IsOptional()
  @IsString({ message: 'sharedAssetId повинен бути рядком' })
  sharedAssetId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'Формат часу має бути HH:mm (наприклад, 14:00)' })
  checkInTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'Формат часу має бути HH:mm (наприклад, 11:00)' })
  checkOutTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  cleaningBufferMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  minNights?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minNoticeHours?: number;

  @IsOptional()
  @IsBoolean()
  blockServicesFullCheckInDay?: boolean;

  @IsOptional()
  @IsBoolean()
  autoCreateSharedAsset?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

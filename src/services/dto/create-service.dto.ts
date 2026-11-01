import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsArray,
  IsEnum,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceCategory, SlotGenerationMode } from '@/generated/prisma/enums';

export class CreateServiceDto {
  @IsOptional()
  @IsEnum(ServiceCategory, { message: 'Невірна категорія послуги' })
  category?: ServiceCategory;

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
  @IsString({ message: 'pricingTemplateId повинен бути рядком' })
  pricingTemplateId?: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Базова ціна повинна бути числом' })
  @Min(0, { message: 'Базова ціна не може бути відʼємною' })
  basePrice: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Тривалість повинна бути числом' })
  @Min(15, { message: 'Мінімальна тривалість 15 хв' })
  durationMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Доплата за додаткову годину повинна бути числом' })
  @Min(0)
  pricePerExtraHour?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Максимальна місткість повинна бути числом' })
  @Min(1)
  capacityMax?: number;

  @IsOptional()
  @IsString({ message: 'sharedAssetId повинен бути рядком' })
  sharedAssetId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Буфер підготовки повинен бути числом' })
  @Min(0)
  bufferBeforeMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Буфер прибирання повинен бути числом' })
  @Min(0)
  bufferAfterMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Час завчасного замовлення повинен бути числом' })
  @Min(0)
  minNoticeHours?: number;

  @IsOptional()
  @IsEnum(SlotGenerationMode, { message: 'Невірний режим генерації слотів' })
  slotMode?: SlotGenerationMode;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Крок слотів повинен бути числом' })
  @Min(15)
  slotStepMinutes?: number;

  @IsOptional()
  @IsArray({ message: 'Фіксовані слоти повинні бути масивом рядків HH:mm' })
  @IsString({ each: true })
  fixedSlotTimes?: string[];

  @IsOptional()
  @IsBoolean()
  autoCreateSharedAsset?: boolean;

  @IsOptional()
  @IsBoolean()
  isStandalone?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

import { IsNotEmpty, IsString, IsNumber, IsOptional, IsBoolean, IsEnum, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { DiscountType } from '@/generated/prisma/enums';

export class CreateDiscountRuleDto {
  @IsString({ message: 'Назва повинна бути рядком' })
  @IsNotEmpty({ message: 'Назва обовʼязкова' })
  name: string;

  @IsEnum(DiscountType, { message: 'Невірний тип знижки (LENGTH_OF_STAY, EARLY_BIRD, LAST_MINUTE)' })
  type: DiscountType;

  @Type(() => Number)
  @IsNumber({}, { message: 'Відсоток знижки має бути числом' })
  @Min(1)
  @Max(100)
  discountPercent: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Поріг днів/ночей має бути числом' })
  @Min(1)
  thresholdValue: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

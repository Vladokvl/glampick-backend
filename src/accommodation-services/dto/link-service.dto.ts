import { IsNumber, IsOptional, IsBoolean, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class LinkServiceDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Спеціальна ціна повинна бути числом' })
  @Min(0, { message: 'Спеціальна ціна не може бути відʼємною' })
  specialPrice?: number;

  @IsOptional()
  @IsBoolean()
  isFreeWithStay?: boolean;

  @IsOptional()
  @IsBoolean()
  isExclusiveToGuests?: boolean;

  @IsOptional()
  @IsBoolean()
  isUnlimitedTime?: boolean;

  @IsOptional()
  @IsString()
  usageRules?: string;

  @IsOptional()
  @IsString()
  defaultReadyTime?: string;

  @IsOptional()
  @IsBoolean()
  syncSharedAsset?: boolean;
}

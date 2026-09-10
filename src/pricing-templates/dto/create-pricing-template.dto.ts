import { IsNotEmpty, IsString, IsNumber, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePricingTemplateDto {
  @IsString({ message: 'Назва повинна бути рядком' })
  @IsNotEmpty({ message: 'Назва обовʼязкова' })
  name: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна за ніч повинна бути числом' })
  @Min(0, { message: 'Ціна не може бути відʼємною' })
  pricePerNight: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна у вихідні повинна бути числом' })
  @Min(0, { message: 'Ціна не може бути відʼємною' })
  weekendPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Кількість гостей повинна бути числом' })
  @Min(1, { message: 'Мінімум 1 гість у базовій ціні' })
  capacityIncluded?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Доплата за гостя повинна бути числом' })
  @Min(0, { message: 'Доплата не може бути відʼємною' })
  extraGuestFee?: number;
}

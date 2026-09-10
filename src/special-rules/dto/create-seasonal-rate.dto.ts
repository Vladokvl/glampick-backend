import { IsNotEmpty, IsString, IsNumber, IsOptional, IsDateString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSeasonalRateDto {
  @IsString({ message: 'Назва повинна бути рядком' })
  @IsNotEmpty({ message: 'Назва обовʼязкова' })
  name: string;

  @IsOptional()
  @IsString()
  templateId?: string;

  @IsOptional()
  @IsString()
  accommodationId?: string;

  @IsOptional()
  @IsString()
  serviceId?: string;

  @IsDateString({}, { message: 'Початкова дата має бути формату ISO (YYYY-MM-DD)' })
  startDate: string;

  @IsDateString({}, { message: 'Кінцева дата має бути формату ISO (YYYY-MM-DD)' })
  endDate: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна повинна бути числом' })
  @Min(0)
  pricePerNight: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна у вихідні повинна бути числом' })
  @Min(0)
  weekendPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  minStayNights?: number;
}

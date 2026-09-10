// Calculate Accommodation DTO

import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsUUID, Max, Min } from 'class-validator';

export class CalculateAccommodationPriceDto {
  @IsUUID('4', { message: 'wrong accomodationId' })
  accommodationId!: string;

  @IsISO8601({}, { message: 'checkIn повинен бути у форматі дати (YYYY-MM-DD)' })
  checkIn!: string;

  @IsISO8601({}, { message: 'checkOut повинен бути у форматі дати (YYYY-MM-DD)' })
  checkOut!: string;

  @Type(() => Number)
  @IsInt({ message: 'Кількість гостей повинна бути цілим числом' })
  @Min(1, { message: 'Мінімум 1 гість' })
  @Max(50, { message: 'Максимум 50 гостей' })
  guestCount!: number;
}

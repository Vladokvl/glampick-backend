import { IsUUID, IsISO8601, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class SearchAccommodationsDto {
  @IsUUID('4', { message: 'locationId повинен бути валідним UUID' })
  locationId: string;

  @IsISO8601({}, { message: 'checkIn повинен бути у форматі дати (YYYY-MM-DD)' })
  checkIn: string;

  @IsISO8601({}, { message: 'checkOut повинен бути у форматі дати (YYYY-MM-DD)' })
  checkOut: string;

  @Type(() => Number)
  @IsInt({ message: 'Кількість гостей повинна бути цілим числом' })
  @Min(1, { message: 'Мінімум 1 гість' })
  @Max(50, { message: 'Максимум 50 гостей' })
  guestCount: number;
}

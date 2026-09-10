import { IsUUID, IsInt, Min, Max, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class MonthCalendarDto {
  @IsOptional()
  @IsUUID('4', { message: 'accommodationId повинен бути валідним UUID' })
  accommodationId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'serviceId повинен бути валідним UUID' })
  serviceId?: string;

  @Type(() => Number)
  @IsInt({ message: 'Рік повинен бути цілим числом' })
  @Min(2025, { message: 'Рік не може бути меншим за 2025' })
  @Max(2035, { message: 'Рік не може перевищувати 2035' })
  year: number;

  @Type(() => Number)
  @IsInt({ message: 'Місяць повинен бути числом від 1 до 12' })
  @Min(1, { message: 'Місяць не може бути меншим за 1' })
  @Max(12, { message: 'Місяць не може перевищувати 12' })
  month: number;
}

import { IsUUID, IsISO8601, IsInt, IsOptional, IsArray, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CalculateServicePriceDto {
  @IsUUID('4', { message: 'serviceId повинен бути валідним UUID' })
  serviceId: string;

  // Якщо послуга замовляється як Add-on до конкретного будиночка
  @IsOptional()
  @IsUUID('4', { message: 'accommodationId повинен бути валідним UUID' })
  accommodationId?: string;

  // Дати проживання гостя (потрібні для валідації, що послуга потрапляє в період заїзду)
  @IsOptional()
  @IsISO8601({}, { message: 'stayCheckIn повинен бути валідною датою у форматі ISO8601' })
  stayCheckIn?: string;

  @IsOptional()
  @IsISO8601({}, { message: 'stayCheckOut повинен бути валідною датою у форматі ISO8601' })
  stayCheckOut?: string;

  // 1. Для погодинних послуг (зі слотами)
  @IsOptional()
  @IsISO8601({}, { message: 'startTime повинен бути валідною датою й часом у форматі ISO8601' })
  startTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Тривалість повинна бути цілим числом у хвилинах' })
  @Min(15, { message: 'Мінімальна тривалість 15 хвилин' })
  durationMinutes?: number;

  // 2. Для безлімітних послуг (на день, без конкретного слоту часу)
  @IsOptional()
  @IsISO8601({}, { message: 'bookingDate повинен бути у форматі дати (YYYY-MM-DD)' })
  bookingDate?: string;

  // Супутні платні товари/опції (віники, аромаолії тощо)
  @IsOptional()
  @IsArray({ message: 'optionIds повинен бути масивом UUID' })
  @IsUUID('4', { each: true, message: 'Кожен елемент optionIds повинен бути UUID' })
  optionIds?: string[];
}

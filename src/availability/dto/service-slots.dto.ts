import { IsUUID, IsISO8601, IsOptional, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ServiceSlotsDto {
  @IsUUID('4', { message: 'serviceId повинен бути валідним UUID' })
  serviceId: string;

  @IsISO8601({}, { message: 'date повинна бути у форматі YYYY-MM-DD' })
  date: string;

  @IsOptional()
  @IsUUID('4', { message: 'accommodationId повинен бути валідним UUID' })
  accommodationId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'durationMinutes має бути цілим числом' })
  @Min(30)
  durationMinutes?: number;
}

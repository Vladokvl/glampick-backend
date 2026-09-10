import { IsUUID, IsISO8601, IsOptional } from 'class-validator';

export class ServiceSlotsDto {
  @IsUUID('4', { message: 'serviceId повинен бути валідним UUID' })
  serviceId: string;

  @IsISO8601({}, { message: 'date повинна бути у форматі YYYY-MM-DD' })
  date: string;

  @IsOptional()
  @IsUUID('4', { message: 'accommodationId повинен бути валідним UUID' })
  accommodationId?: string;
}

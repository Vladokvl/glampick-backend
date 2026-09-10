import { IsNotEmpty, IsString, IsNumber, IsDateString, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class AddServiceItemDto {
  @IsString({ message: 'serviceId обовʼязковий' })
  @IsNotEmpty()
  serviceId: string;

  @IsDateString({}, { message: 'startTime має бути ISO датою' })
  startTime: string;

  @IsDateString({}, { message: 'endTime має бути ISO датою' })
  endTime: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  customPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  guestCount?: number;
}

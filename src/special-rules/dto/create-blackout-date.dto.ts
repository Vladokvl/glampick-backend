import { IsNotEmpty, IsString, IsOptional, IsDateString } from 'class-validator';

export class CreateBlackoutDateDto {
  @IsString({ message: 'Причина повинна бути рядком' })
  @IsNotEmpty({ message: 'Причина обовʼязкова (наприклад, "Генеральне прибирання" або "Ремонт")' })
  reason: string;

  @IsDateString({}, { message: 'Початкова дата має бути ISO (YYYY-MM-DD)' })
  startDate: string;

  @IsDateString({}, { message: 'Кінцева дата має бути ISO (YYYY-MM-DD)' })
  endDate: string;

  @IsOptional()
  @IsString()
  accommodationId?: string;

  @IsOptional()
  @IsString()
  serviceId?: string;
}

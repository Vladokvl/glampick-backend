import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateLocationDto {
  @IsString()
  @IsNotEmpty({ message: 'Назва локації обовʼязкова' })
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  timezone?: string;

  @IsInt()
  @Min(0)
  @Max(23)
  @IsOptional()
  workStartHour?: number;

  @IsInt()
  @Min(0)
  @Max(23)
  @IsOptional()
  workEndHour?: number;
}

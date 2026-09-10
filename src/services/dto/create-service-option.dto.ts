import { IsNotEmpty, IsString, IsNumber, IsOptional, IsBoolean, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateServiceOptionDto {
  @IsString({ message: 'Назва повинна бути рядком' })
  @IsNotEmpty({ message: 'Назва обовʼязкова' })
  name: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Ціна повинна бути числом' })
  @Min(0, { message: 'Ціна не може бути відʼємною' })
  price: number;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

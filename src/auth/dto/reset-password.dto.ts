import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ description: 'Секретний токен відновлення з email' })
  @IsString()
  @IsNotEmpty({ message: 'Токен є обов’язковим' })
  token!: string;

  @ApiProperty({ description: 'Новий пароль користувача (мінімум 6 символів)' })
  @IsString()
  @MinLength(6, { message: 'Пароль повинен містити щонайменше 6 символів' })
  password!: string;
}

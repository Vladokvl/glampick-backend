import { IsEmail, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterUserDto {
  @ApiProperty({ example: 'host@glampick.ua', description: 'Електронна пошта користувача' })
  @IsEmail({}, { message: 'Невірний формат email' })
  @IsNotEmpty({ message: 'Email не може бути порожнім' })
  email!: string;

  @ApiProperty({ example: 'SecurePassword123!', description: 'Пароль (мінімум 6 символів)' })
  @IsString()
  @MinLength(6, { message: 'Мінімальна довжина пароля — 6 символів' })
  password!: string;

  @ApiPropertyOptional({ example: 'Олександр', description: "Ім'я хоста" })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: '+380501234567', description: 'Контактний номер телефону' })
  @IsString()
  @IsOptional()
  phone?: string;
}

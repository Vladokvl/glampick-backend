import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'host@glampick.ua' })
  @IsEmail({}, { message: 'Введіть коректну адресу електронної пошти' })
  @IsNotEmpty({ message: 'Email є обов’язковим' })
  email!: string;
}

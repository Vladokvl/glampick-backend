import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class AuthUserDto {
  @IsEmail({}, { message: 'wrond Email format' })
  @IsNotEmpty({ message: 'Email should not be empty' })
  email!: string;

  @IsString()
  @MinLength(6, { message: 'Password min length is 6' })
  password!: string;
}

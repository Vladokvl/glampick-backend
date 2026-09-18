import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @IsString({ message: 'Refresh токен має бути рядком' })
  @IsNotEmpty({ message: 'Refresh токен обовʼязковий' })
  refreshToken: string;
}

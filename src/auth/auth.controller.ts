import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { AuthUserDto } from './dto/auth-user.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { AuthGuard } from './guards/auth.guard';
import { RegisterUserDto } from './dto/register-user.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Public } from './decorators/public.decorator';

function getClientMetadata(req: Request) {
  const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
  const userAgent = req.headers['user-agent'];
  return { ipAddress, userAgent };
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({ summary: 'Вхід користувача / хоста з видачею Access (3 год) та Refresh (30 днів) токенів' })
  @Throttle({ default: { limit: 30, ttl: 60000 } }) // Захист від брутфорсу
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async authLogin(@Body() loginDto: AuthUserDto, @Req() req: Request) {
    return this.authService.login(loginDto, getClientMetadata(req));
  }

  @ApiOperation({ summary: 'Реєстрація нового хоста або адміністратора' })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Public()
  @Post('register')
  async authRegister(@Body() registerUser: RegisterUserDto, @Req() req: Request) {
    return this.authService.register(registerUser, getClientMetadata(req));
  }

  @ApiOperation({ summary: 'Оновлення Access токена через валідний Refresh токен із його ротацією' })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refreshToken(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refreshToken(dto, getClientMetadata(req));
  }

  @ApiOperation({ summary: 'Вихід із системи на поточному пристрої (відкликання Refresh сесії)' })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto);
  }

  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Вихід із системи на всіх пристроях (відкликання всіх сесій користувача)' })
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  async logoutAll(@Req() req: any) {
    return this.authService.logoutAll(req.user.sub);
  }

  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Отримання профілю поточного авторизованого користувача' })
  @UseGuards(AuthGuard)
  @Get('me')
  async getProfile(@Req() req: any) {
    return this.authService.getMe(req.user.sub);
  }

  @ApiOperation({ summary: 'Запит на відновлення пароля (надсилання одноразового посилання на email)' })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @ApiOperation({ summary: 'Встановлення нового пароля за секретним токеном з email' })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}

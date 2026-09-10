import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthUserDto } from './dto/auth-user.dto';
import { AuthGuard } from './guards/auth.guard';
import { CreateUserDto } from '@/users/dto/create-user.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async authLogin(@Body() loginDto: AuthUserDto) {
    return this.authService.login(loginDto);
  }

  @Post('register')
  async authRegister(@Body() registerUser: CreateUserDto) {
    return this.authService.register(registerUser);
  }

  @UseGuards(AuthGuard)
  @Get('me')
  getProfile(@Req() req: any) {
    return req.user;
  }
}

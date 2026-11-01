import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SubscriptionsService } from './subscriptions.service';
import { CheckoutSubscriptionDto } from './dto/checkout-subscription.dto';
import { AuthGuard } from '@/auth/guards/auth.guard';
import { RolesGuard } from '@/auth/guards/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Public } from '@/auth/decorators/public.decorator';
import { Role } from '@/generated/prisma/enums';

@ApiTags('Subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @ApiOperation({ summary: 'Публічний список тарифних планів платформи (Free, Standard, Extended)' })
  @Public()
  @Get('plans')
  getPlans() {
    return this.subscriptionsService.getPlans();
  }

  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Перегляд поточної підписки хоста (тариф, активність, дні до завершення)' })
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.HOST, Role.SUPER_ADMIN)
  @Get('my')
  getMySubscription(@CurrentUser('sub') userId: string) {
    return this.subscriptionsService.getMySubscription(userId);
  }

  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Створення рахунку на покупку або подовження підписки (Mock або Monobank)' })
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.HOST, Role.SUPER_ADMIN)
  @Post('checkout')
  createCheckout(
    @CurrentUser('sub') userId: string,
    @Body() dto: CheckoutSubscriptionDto,
  ) {
    return this.subscriptionsService.createCheckoutSession(userId, dto);
  }

  @ApiOperation({ summary: 'Емуляція успішної оплати рахунку підписки (активує тариф і додає дні)' })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('mock/success/:invoiceId')
  simulateMockSuccess(@Param('invoiceId') invoiceId: string) {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_MOCK_PAYMENTS !== 'true'
    ) {
      throw new ForbiddenException('Mock subscriptions are disabled in production environment');
    }
    return this.subscriptionsService.confirmPayment(invoiceId);
  }

  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Історія рахунків та оплат підписок хоста' })
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.HOST, Role.SUPER_ADMIN)
  @Get('invoices')
  getInvoices(@CurrentUser('sub') userId: string) {
    return this.subscriptionsService.getInvoicesHistory(userId);
  }
}

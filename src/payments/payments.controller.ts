import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Res,
  Headers,
  ForbiddenException,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Public()
  @ApiOperation({ summary: 'Шлюзовий редирект повернення з WayForPay (перетворення POST у GET 303)' })
  @Post('return/wayforpay')
  async handleWayForPayPostReturn(
    @Query('token') queryToken: string,
    @Body() body: any,
    @Res() res: Response,
  ) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3100';
    const token = queryToken || body?.orderReference;

    if (body?.orderReference && (body?.transactionStatus === 'Approved' || !body?.transactionStatus)) {
      try {
        await this.paymentsService.handleWebhook('wayforpay', body, {});
      } catch {
        // Продовжуємо редирект, навіть якщо вебхук вже оброблено або надіслано паралельно
      }
    }

    return res.redirect(303, `${frontendUrl}/booking/${token}?payment=wfp_success`);
  }

  @Public()
  @ApiOperation({ summary: 'Шлюзовий GET редирект повернення з WayForPay' })
  @Get('return/wayforpay')
  async handleWayForPayGetReturn(
    @Query('token') queryToken: string,
    @Res() res: Response,
  ) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3100';
    return res.redirect(303, `${frontendUrl}/booking/${queryToken}?payment=wfp_success`);
  }

  @ApiOperation({ summary: 'Ініціалізація сесії оплати замовлення (Monobank або Mock)' })
  @Post('initiate/:orderId')
  async initiatePayment(
    @Param('orderId') orderId: string,
    @Body() dto: InitiatePaymentDto,
  ) {
    return this.paymentsService.initiatePayment(orderId, dto.provider);
  }

  @ApiOperation({ summary: 'Вебхук для отримання статусу платежу від платіжних провайдерів' })
  @Post('webhook/:provider')
  async handleWebhook(
    @Param('provider') provider: string,
    @Body() payload: any,
    @Headers() headers: any,
  ) {
    if (
      provider === 'mock' &&
      process.env.NODE_ENV === 'production' &&
      process.env.STRICT_PROD_PAYMENTS === 'true'
    ) {
      throw new ForbiddenException('Mock webhook is disabled in production environment');
    }
    return this.paymentsService.handleWebhook(provider, payload, headers);
  }

  @ApiOperation({ summary: 'Емуляція успішної оплати (для тестування та демо-режиму)' })
  @Post('mock/success/:orderId')
  async simulateSuccess(@Param('orderId') orderId: string) {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.STRICT_PROD_PAYMENTS === 'true'
    ) {
      throw new ForbiddenException('Mock payments are disabled in production environment');
    }
    return this.paymentsService.simulateMockSuccess(orderId);
  }

  @ApiOperation({ summary: 'Емуляція відхиленої оплати (для тестування та демо-режиму)' })
  @Post('mock/fail/:orderId')
  async simulateFail(
    @Param('orderId') orderId: string,
    @Body('reason') reason?: string,
  ) {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.STRICT_PROD_PAYMENTS === 'true'
    ) {
      throw new ForbiddenException('Mock payments are disabled in production environment');
    }
    return this.paymentsService.simulateMockFail(orderId, reason);
  }
}

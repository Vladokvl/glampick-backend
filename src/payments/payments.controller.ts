import {
  Controller,
  Post,
  Body,
  Param,
  Headers,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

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

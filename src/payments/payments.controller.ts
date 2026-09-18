import {
  Controller,
  Post,
  Body,
  Param,
  Headers,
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
    return this.paymentsService.handleWebhook(provider, payload, headers);
  }

  @ApiOperation({ summary: 'Емуляція успішної оплати (для тестування та демо-режиму)' })
  @Post('mock/success/:orderId')
  async simulateSuccess(@Param('orderId') orderId: string) {
    return this.paymentsService.simulateMockSuccess(orderId);
  }

  @ApiOperation({ summary: 'Емуляція відхиленої оплати (для тестування та демо-режиму)' })
  @Post('mock/fail/:orderId')
  async simulateFail(
    @Param('orderId') orderId: string,
    @Body('reason') reason?: string,
  ) {
    return this.paymentsService.simulateMockFail(orderId, reason);
  }
}

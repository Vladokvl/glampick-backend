import {
  Controller,
  Post,
  Body,
  Param,
  Headers,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  /**
   * 1. Ініціалізація сесії оплати для замовлення
   */
  @Post('initiate/:orderId')
  async initiatePayment(
    @Param('orderId') orderId: string,
    @Body() dto: InitiatePaymentDto,
  ) {
    return this.paymentsService.initiatePayment(orderId, dto.provider);
  }

  /**
   * 2. Вебхук від платіжних провайдерів (Monobank, LiqPay, Mock)
   */
  @Post('webhook/:provider')
  async handleWebhook(
    @Param('provider') provider: string,
    @Body() payload: any,
    @Headers() headers: any,
  ) {
    return this.paymentsService.handleWebhook(provider, payload, headers);
  }

  /**
   * 3. Симуляція успішної оплати (для тестування без реальних карток)
   */
  @Post('mock/success/:orderId')
  async simulateSuccess(@Param('orderId') orderId: string) {
    return this.paymentsService.simulateMockSuccess(orderId);
  }

  /**
   * 4. Симуляція відхиленої оплати (для тестування)
   */
  @Post('mock/fail/:orderId')
  async simulateFail(
    @Param('orderId') orderId: string,
    @Body('reason') reason?: string,
  ) {
    return this.paymentsService.simulateMockFail(orderId, reason);
  }
}

import { Injectable, Logger } from '@nestjs/common';
import {
  IPaymentGateway,
  CreatePaymentSessionParams,
  PaymentSessionResult,
  WebhookProcessingResult,
} from '../interfaces/payment-gateway.interface';
import { randomUUID } from 'crypto';

@Injectable()
export class MockPaymentGateway implements IPaymentGateway {
  readonly providerName = 'mock';
  private readonly logger = new Logger(MockPaymentGateway.name);

  async createPaymentSession(
    params: CreatePaymentSessionParams,
  ): Promise<PaymentSessionResult> {
    const paymentId = `mock_pay_${Date.now()}_${randomUUID().slice(0, 8)}`;
    const checkoutUrl = `/api/payments/mock/checkout/${params.orderId}?paymentId=${paymentId}&amount=${params.amount}`;

    this.logger.log(
      `[MockPayment] Created session for order ${params.orderId}: ${params.amount} ${params.currency}`,
    );

    return {
      paymentId,
      checkoutUrl,
    };
  }

  async verifyAndParseWebhook(
    payload: any,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`[MockPayment] Received webhook: ${JSON.stringify(payload)}`);

    return {
      orderId: payload.orderId,
      isSuccess: payload.status === 'success',
      transactionId: payload.transactionId ?? `mock_txn_${Date.now()}`,
      amount: payload.amount,
      failureReason: payload.failureReason,
    };
  }
}

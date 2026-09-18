import { Injectable, Logger } from '@nestjs/common';
import {
  IPaymentGateway,
  CreatePaymentSessionParams,
  PaymentSessionResult,
  WebhookProcessingResult,
} from '../interfaces/payment-gateway.interface';

@Injectable()
export class MonobankPaymentGateway implements IPaymentGateway {
  readonly providerName = 'monobank';
  private readonly logger = new Logger(MonobankPaymentGateway.name);

  async createPaymentSession(
    params: CreatePaymentSessionParams,
  ): Promise<PaymentSessionResult> {
    // Monobank amounts are in kopecks (cents)
    const amountInKopecks = Math.round(params.amount * 100);

    this.logger.log(
      `[Monobank] Creating invoice for order ${params.orderId}: ${amountInKopecks} kopecks`,
    );

    // In a live production environment with Monobank token:
    // POST to https://api.monobank.ua/api/merchant/invoice/create
    // For now we prepare the payload structure and fallback url
    const invoiceId = `mono_inv_${Date.now()}`;
    const checkoutUrl = `https://pay.mbnk.biz/${invoiceId}`;

    return {
      paymentId: invoiceId,
      checkoutUrl,
    };
  }

  async verifyAndParseWebhook(
    payload: any,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`[Monobank] Webhook received: invoiceId=${payload?.invoiceId}`);

    const isSuccess = payload?.status === 'success';

    return {
      orderId: payload?.reference, // Order ID was passed as reference
      isSuccess,
      transactionId: payload?.invoiceId,
      amount: payload?.amount ? payload.amount / 100 : undefined,
      failureReason: payload?.failureReason,
    };
  }
}

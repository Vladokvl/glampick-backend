import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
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
  private cachedPubKey: string | null = null;
  private pubKeyFetchedAt = 0;

  private async getMonobankPubKey(): Promise<string | null> {
    const oneDay = 24 * 60 * 60 * 1000;
    if (this.cachedPubKey && Date.now() - this.pubKeyFetchedAt < oneDay) {
      return this.cachedPubKey;
    }

    try {
      const res = await fetch('https://api.monobank.ua/api/merchant/pubkey');
      if (res.ok) {
        const data = await res.json();
        if (data.key) {
          const rawKey = data.key;
          // Format as PEM if not already
          this.cachedPubKey = rawKey.includes('-----BEGIN PUBLIC KEY-----')
            ? rawKey
            : `-----BEGIN PUBLIC KEY-----\n${rawKey}\n-----END PUBLIC KEY-----`;
          this.pubKeyFetchedAt = Date.now();
          return this.cachedPubKey;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to fetch Monobank pubkey: ${err?.message}`);
    }
    return null;
  }

  async createPaymentSession(
    params: CreatePaymentSessionParams,
  ): Promise<PaymentSessionResult> {
    // Monobank amounts are in kopecks (cents)
    const amountInKopecks = Math.round(params.amount * 100);

    this.logger.log(
      `[Monobank] Creating invoice for order ${params.orderId}: ${amountInKopecks} kopecks`,
    );

    // When real live credentials are connected, POST to https://api.monobank.ua/api/merchant/invoice/create
    const invoiceId = `mono_inv_${Date.now()}`;
    const checkoutUrl = `https://pay.mbnk.biz/${invoiceId}`;

    return {
      paymentId: invoiceId,
      checkoutUrl,
    };
  }

  async verifyAndParseWebhook(
    payload: any,
    headers?: any,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`[Monobank] Webhook received: invoiceId=${payload?.invoiceId}`);

    const signature = headers?.['x-sign'] || headers?.['X-Sign'];
    if (signature && process.env.NODE_ENV === 'production') {
      const pubKey = await this.getMonobankPubKey();
      if (pubKey) {
        try {
          const verify = crypto.createVerify('SHA256');
          const rawBody = typeof payload === 'string' ? payload : JSON.stringify(payload);
          verify.update(rawBody);
          const isValid = verify.verify(pubKey, signature, 'base64');
          if (!isValid) {
            this.logger.error('[Monobank] Invalid signature received on webhook');
            throw new BadRequestException('Недійсний цифровий підпис вебхука Monobank (X-Sign)');
          }
        } catch (err: any) {
          this.logger.error(`[Monobank] Signature verification error: ${err?.message}`);
          throw new BadRequestException('Помилка валідації цифрового підпису Monobank');
        }
      }
    }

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

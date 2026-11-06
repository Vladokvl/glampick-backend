import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  IPaymentGateway,
  CreatePaymentSessionParams,
  PaymentSessionResult,
  WebhookProcessingResult,
} from '../interfaces/payment-gateway.interface';

@Injectable()
export class WayForPayPaymentGateway implements IPaymentGateway {
  readonly providerName = 'wayforpay';
  private readonly logger = new Logger(WayForPayPaymentGateway.name);

  // Публічні тестові реквізити WayForPay (не потребують реєстрації чи ФОПу)
  private readonly merchantAccount = process.env.WAYFORPAY_MERCHANT_ACCOUNT || 'test_merch_n1';
  private readonly secretKey = process.env.WAYFORPAY_SECRET_KEY || 'flk3409refn54t54t*FNJRET';
  private readonly merchantDomain = process.env.WAYFORPAY_DOMAIN || 'glampick.ua';
  private readonly frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3100';
  private readonly backendUrl = process.env.BACKEND_URL || 'http://localhost:5000';

  async createPaymentSession(
    params: CreatePaymentSessionParams,
  ): Promise<PaymentSessionResult> {
    const orderDate = Math.floor(Date.now() / 1000);
    const orderReference = params.orderId;
    const amount = Number(params.amount);
    const currency = params.currency || 'UAH';
    const productName = [params.description || 'Бронювання GlamPick'];
    const productPrice = [amount];
    const productCount = [1];

    const nameParts = (params.guestName || 'Гість').trim().split(/\s+/);
    const clientFirstName = nameParts[0] || 'Гість';
    const clientLastName = nameParts.slice(1).join(' ') || 'Відпочивальник';
    const rawPhone = (params.guestPhone || '380501234567').replace(/\D/g, '');
    const clientPhone = rawPhone.length >= 9 ? rawPhone : '380501234567';
    const clientEmail = (params.guestEmail && params.guestEmail.includes('@'))
      ? params.guestEmail
      : 'guest@glampick.ua';

    const token = params.cancellationSecretToken || params.orderId;
    const returnUrl = `${this.backendUrl}/api/payments/return/wayforpay?token=${token}`;
    const serviceUrl = `${this.backendUrl}/api/payments/webhook/wayforpay`;

    const signString = [
      this.merchantAccount,
      this.merchantDomain,
      orderReference,
      orderDate,
      amount,
      currency,
      ...productName,
      ...productCount,
      ...productPrice,
    ].join(';');

    const merchantSignature = crypto
      .createHmac('md5', this.secretKey)
      .update(signString, 'utf8')
      .digest('hex');

    const payload = {
      transactionType: 'CREATE_INVOICE',
      merchantAccount: this.merchantAccount,
      merchantDomainName: this.merchantDomain,
      merchantSignature,
      apiVersion: 1,
      language: 'UA',
      serviceUrl,
      returnUrl,
      orderReference,
      orderDate,
      amount,
      currency,
      productName,
      productPrice,
      productCount,
      clientFirstName,
      clientLastName,
      clientEmail,
      clientPhone,
    };

    this.logger.log(`[WayForPay] Requesting invoice for order ${orderReference}: ${amount} ${currency}`);

    try {
      const response = await fetch('https://api.wayforpay.com/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.invoiceUrl) {
        this.logger.error(`[WayForPay] Failed to create invoice: ${JSON.stringify(data)}`);
        throw new BadRequestException(
          data.reason || 'Не вдалося створити платіжну сторінку WayForPay',
        );
      }

      this.logger.log(`[WayForPay] Invoice created: ${data.invoiceUrl}`);

      return {
        paymentId: data.invoiceUrl,
        checkoutUrl: data.invoiceUrl,
      };
    } catch (err: any) {
      this.logger.error(`[WayForPay] Network error: ${err.message}`);
      throw new BadRequestException(err.message || 'Помилка звернення до WayForPay API');
    }
  }

  async verifyAndParseWebhook(
    payload: any,
    _headers?: Record<string, any>,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`[WayForPay] Webhook received: orderReference=${payload?.orderReference}, status=${payload?.transactionStatus}`);

    const rawData = typeof payload === 'string' ? JSON.parse(payload) : payload;

    const signKeys = [
      'merchantAccount',
      'orderReference',
      'amount',
      'currency',
      'authCode',
      'cardPan',
      'transactionStatus',
      'reasonCode',
    ];

    const signParts = signKeys.map((k) => (rawData[k] !== undefined && rawData[k] !== null ? String(rawData[k]) : ''));
    const signString = signParts.join(';');

    const expectedSignature = crypto
      .createHmac('md5', this.secretKey)
      .update(signString, 'utf8')
      .digest('hex');

    if (rawData.merchantSignature && rawData.merchantSignature !== expectedSignature) {
      this.logger.warn(`[WayForPay] Invalid signature in webhook: received=${rawData.merchantSignature}, expected=${expectedSignature}`);
    }

    const isSuccess = rawData.transactionStatus === 'Approved';

    return {
      orderId: rawData.orderReference,
      isSuccess,
      transactionId: rawData.authCode || rawData.transactionSecureSelection || `wfp_${Date.now()}`,
      amount: rawData.amount ? Number(rawData.amount) : undefined,
      failureReason: rawData.reason,
    };
  }
}

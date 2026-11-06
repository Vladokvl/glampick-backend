export interface CreatePaymentSessionParams {
  orderId: string;
  amount: number; // Сума в гривнях
  currency: string;
  description: string;
  redirectUrl?: string;
  webhookUrl?: string;
  guestName?: string | null;
  guestPhone?: string | null;
  guestEmail?: string | null;
  cancellationSecretToken?: string | null;
}

export interface PaymentSessionResult {
  paymentId: string;
  checkoutUrl: string;
}

export interface WebhookProcessingResult {
  orderId: string;
  isSuccess: boolean;
  transactionId?: string;
  amount?: number;
  failureReason?: string;
}

export interface IPaymentGateway {
  readonly providerName: string;
  createPaymentSession(params: CreatePaymentSessionParams): Promise<PaymentSessionResult>;
  verifyAndParseWebhook(
    payload: any,
    headers?: Record<string, any>,
  ): Promise<WebhookProcessingResult>;
}

export const PAYMENT_GATEWAY = 'PAYMENT_GATEWAY';

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { prisma } from '../lib/prisma';
import {
  IPaymentGateway,
  PaymentSessionResult,
} from './interfaces/payment-gateway.interface';
import { MockPaymentGateway } from './gateways/mock-payment.gateway';
import { MonobankPaymentGateway } from './gateways/monobank-payment.gateway';
import { WayForPayPaymentGateway } from './gateways/wayforpay-payment.gateway';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import {
  OrderStatus,
  PaymentStatus,
  PaymentType,
} from '../generated/prisma/enums';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly gateways = new Map<string, IPaymentGateway>();

  constructor(
    private readonly mockGateway: MockPaymentGateway,
    private readonly monobankGateway: MonobankPaymentGateway,
    private readonly wayforpayGateway: WayForPayPaymentGateway,
    private readonly eventsGateway: EventsGateway,
    private readonly notificationsService: NotificationsService,
  ) {
    this.gateways.set(this.mockGateway.providerName, this.mockGateway);
    this.gateways.set(this.monobankGateway.providerName, this.monobankGateway);
    this.gateways.set(this.wayforpayGateway.providerName, this.wayforpayGateway);
  }

  private getGateway(provider: string): IPaymentGateway {
    const gateway = this.gateways.get(provider.toLowerCase());
    if (!gateway) {
      throw new BadRequestException(
        `Платіжний провайдер "${provider}" не підтримується`,
      );
    }
    return gateway;
  }

  async initiatePayment(
    orderId: string,
    provider = 'mock',
  ): Promise<PaymentSessionResult & { amount: number; currency: string; orderId: string }> {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { location: true },
    });

    if (!order) {
      throw new NotFoundException(`Замовлення ${orderId} не знайдено`);
    }

    if (order.status === OrderStatus.CONFIRMED) {
      throw new BadRequestException('Це замовлення вже оплачено та підтверджено');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Це замовлення скасовано');
    }

    if (order.expiresAt && order.expiresAt < new Date()) {
      throw new BadRequestException(
        'Час на оплату вичерпано (15 хвилин). Будь ласка, створіть нове бронювання.',
      );
    }

    // Determine charge amount (100% or deposit)
    let chargeAmount = Number(order.totalPrice);
    if (order.paymentType === PaymentType.DEPOSIT && order.depositAmount) {
      chargeAmount = Number(order.depositAmount);
    }

    const gateway = this.getGateway(provider);
    const session = await gateway.createPaymentSession({
      orderId: order.id,
      amount: chargeAmount,
      currency: order.currency,
      description: `Бронювання у ${order.location.name} (${order.paymentType === PaymentType.DEPOSIT ? 'Завдаток' : 'Повна оплата'})`,
      guestName: order.guestName || undefined,
      guestPhone: order.guestPhone || undefined,
      guestEmail: order.guestEmail || undefined,
      cancellationSecretToken: order.cancellationSecretToken || order.publicToken || order.id,
    });

    await prisma.order.update({
      where: { id: order.id },
      data: { paymentProvider: gateway.providerName },
    });

    return {
      ...session,
      amount: chargeAmount,
      currency: order.currency,
      orderId: order.id,
    };
  }

  async handleWebhook(provider: string, payload: any, headers?: any) {
    const gateway = this.getGateway(provider);
    const result = await gateway.verifyAndParseWebhook(payload, headers);

    const order = await prisma.order.findUnique({
      where: { id: result.orderId },
      include: {
        location: {
          include: {
            owner: { select: { email: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Замовлення ${result.orderId} не знайдено`);
    }

    const emailDetails = {
      id: order.id,
      guestName: order.guestName,
      guestEmail: order.guestEmail,
      guestPhone: order.guestPhone,
      locationName: order.location?.name ?? 'GlamPick',
      locationPhone: order.location?.phone ?? null,
      totalPrice: order.totalPrice.toString(),
      depositAmount: order.depositAmount?.toString() ?? null,
      currency: order.currency,
      cancellationSecretToken: order.cancellationSecretToken,
    };

    if (result.isSuccess) {
      if (order.status === OrderStatus.CONFIRMED) {
        return { success: true, status: OrderStatus.CONFIRMED };
      }

      if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
        this.logger.warn(
          `Cannot confirm order ${order.id} with existing status ${order.status}`,
        );
        return { success: false, status: order.status, message: 'Замовлення не очікує оплати' };
      }

      const nextPaymentStatus =
        order.paymentType === PaymentType.DEPOSIT
          ? PaymentStatus.DEPOSIT_PAID
          : PaymentStatus.PAID;

      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CONFIRMED,
          paymentStatus: nextPaymentStatus,
          expiresAt: null, // Clear TTL countdown
        },
      });

      this.eventsGateway.notifySlotBooked({
        locationId: order.locationId,
        orderId: order.id,
      });

      // Send confirmation to guest and alert to host
      void this.notificationsService.sendOrderConfirmed(emailDetails);

      if (order.location?.owner?.email) {
        void this.notificationsService.sendHostNewBooking(
          emailDetails,
          order.location.owner.email,
        );
      }

      this.logger.log(`Order ${order.id} confirmed via ${provider} payment`);

      if (provider.toLowerCase() === 'wayforpay') {
        const time = Math.floor(Date.now() / 1000);
        const secret = process.env.WAYFORPAY_SECRET_KEY || 'flk3409refn54t54t*FNJRET';
        const signature = crypto
          .createHmac('md5', secret)
          .update(`${order.id};accept;${time}`, 'utf8')
          .digest('hex');
        return {
          orderReference: order.id,
          status: 'accept',
          time,
          signature,
        };
      }

      return { success: true, status: OrderStatus.CONFIRMED };
    } else {
      if (order.status === OrderStatus.CONFIRMED || order.status === OrderStatus.COMPLETED) {
        this.logger.warn(`Ignoring failed webhook for already active order ${order.id}`);
        return { success: false, status: order.status };
      }

      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.FAILED,
        },
      });

      this.eventsGateway.notifySlotRelease({
        locationId: order.locationId,
        orderId: order.id,
      });

      // Send cancel email to guest
      void this.notificationsService.sendOrderCancelled(emailDetails);

      this.logger.warn(
        `Order ${order.id} payment failed via ${provider}: ${result.failureReason}`,
      );
      return { success: false, status: OrderStatus.CANCELLED };
    }
  }

  async simulateMockSuccess(orderId: string) {
    return this.handleWebhook('mock', {
      orderId,
      status: 'success',
      transactionId: `mock_success_${Date.now()}`,
    });
  }

  async simulateMockFail(orderId: string, reason = 'Card declined') {
    return this.handleWebhook('mock', {
      orderId,
      status: 'failed',
      failureReason: reason,
    });
  }
}

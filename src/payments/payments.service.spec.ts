import { PaymentsService } from './payments.service';
import { MockPaymentGateway } from './gateways/mock-payment.gateway';
import { MonobankPaymentGateway } from './gateways/monobank-payment.gateway';
import { WayForPayPaymentGateway } from './gateways/wayforpay-payment.gateway';
import { EventsGateway } from '../events/events.gateway';
import { prisma } from '../lib/prisma';
import {
  OrderStatus,
  PaymentStatus,
  PaymentType,
} from '../generated/prisma/enums';
import { BadRequestException, NotFoundException } from '@nestjs/common';

jest.mock('../lib/prisma', () => ({
  prisma: {
    order: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

describe('PaymentsService', () => {
  let service: PaymentsService;
  let mockGateway: MockPaymentGateway;
  let monobankGateway: MonobankPaymentGateway;
  let wayforpayGateway: WayForPayPaymentGateway;
  let eventsGateway: jest.Mocked<EventsGateway>;

  const mockOrder = {
    id: 'ord-1',
    locationId: 'loc-1',
    status: OrderStatus.PENDING_PAYMENT,
    paymentStatus: PaymentStatus.UNPAID,
    paymentType: PaymentType.FULL,
    totalPrice: 5000,
    depositAmount: 1500,
    currency: 'UAH',
    expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 min left
    location: { name: 'Eco Glamping' },
  };

  beforeEach(() => {
    mockGateway = new MockPaymentGateway();
    monobankGateway = new MonobankPaymentGateway();
    wayforpayGateway = new WayForPayPaymentGateway();
    eventsGateway = {
      notifySlotHold: jest.fn(),
      notifySlotRelease: jest.fn(),
      notifySlotBooked: jest.fn(),
    } as any;

    const notificationsService = {
      sendOrderReceived: jest.fn().mockResolvedValue(true),
      sendOrderConfirmed: jest.fn().mockResolvedValue(true),
      sendOrderCancelled: jest.fn().mockResolvedValue(true),
      sendHostNewBooking: jest.fn().mockResolvedValue(true),
    } as any;

    service = new PaymentsService(
      mockGateway,
      monobankGateway,
      wayforpayGateway,
      eventsGateway,
      notificationsService,
    );
    jest.clearAllMocks();
  });

  describe('initiatePayment', () => {
    it('should initiate session for full payment', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);
      (prisma.order.update as jest.Mock).mockResolvedValue(mockOrder);

      const result = await service.initiatePayment('ord-1', 'mock');

      expect(result).toBeDefined();
      expect(result.amount).toBe(5000);
      expect(result.currency).toBe('UAH');
      expect(result.checkoutUrl).toContain('mock/checkout/ord-1');
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: { paymentProvider: 'mock' },
      });
    });

    it('should initiate session for deposit payment when paymentType is DEPOSIT', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue({
        ...mockOrder,
        paymentType: PaymentType.DEPOSIT,
      });
      (prisma.order.update as jest.Mock).mockResolvedValue(mockOrder);

      const result = await service.initiatePayment('ord-1', 'mock');

      expect(result.amount).toBe(1500); // Charged deposit amount
    });

    it('should throw NotFoundException if order does not exist', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.initiatePayment('unknown', 'mock')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException if order is already confirmed', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.CONFIRMED,
      });

      await expect(service.initiatePayment('ord-1', 'mock')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException if 15-minute payment time expired', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue({
        ...mockOrder,
        expiresAt: new Date(Date.now() - 60 * 1000), // expired 1 min ago
      });

      await expect(service.initiatePayment('ord-1', 'mock')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('handleWebhook', () => {
    it('should confirm order, clear expiresAt, and broadcast slot:booked on success', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);
      (prisma.order.update as jest.Mock).mockResolvedValue(mockOrder);

      const result = await service.handleWebhook('mock', {
        orderId: 'ord-1',
        status: 'success',
      });

      expect(result.success).toBe(true);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: {
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.PAID,
          expiresAt: null,
        },
      });
      expect(eventsGateway.notifySlotBooked).toHaveBeenCalledTimes(1);
    });

    it('should mark deposit paid when paymentType is DEPOSIT', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue({
        ...mockOrder,
        paymentType: PaymentType.DEPOSIT,
      });
      (prisma.order.update as jest.Mock).mockResolvedValue(mockOrder);

      await service.handleWebhook('mock', {
        orderId: 'ord-1',
        status: 'success',
      });

      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: {
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.DEPOSIT_PAID,
          expiresAt: null,
        },
      });
    });

    it('should cancel order and broadcast slot:release on failed payment', async () => {
      (prisma.order.findUnique as jest.Mock).mockResolvedValue(mockOrder);
      (prisma.order.update as jest.Mock).mockResolvedValue(mockOrder);

      const result = await service.handleWebhook('mock', {
        orderId: 'ord-1',
        status: 'failed',
        failureReason: 'Insufficient funds',
      });

      expect(result.success).toBe(false);
      expect(prisma.order.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.FAILED,
        },
      });
      expect(eventsGateway.notifySlotRelease).toHaveBeenCalledTimes(1);
    });
  });
});

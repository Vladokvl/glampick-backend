import { SubscriptionsService } from './subscriptions.service';
import { prisma } from '@/lib/prisma';
import { SubscriptionTier, PaymentStatus, Role } from '@/generated/prisma/enums';
import { BadRequestException, NotFoundException } from '@nestjs/common';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    subscriptionInvoice: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;

  beforeEach(() => {
    service = new SubscriptionsService();
    jest.clearAllMocks();
  });

  describe('getPlans', () => {
    it('should return all 3 subscription plans', () => {
      const plans = service.getPlans();
      expect(plans).toHaveLength(3);
      expect(plans.map((p) => p.tier)).toEqual([
        SubscriptionTier.FREE,
        SubscriptionTier.STANDARD,
        SubscriptionTier.EXTENDED,
      ]);
    });
  });

  describe('getMySubscription', () => {
    it('should return active subscription with calculated days remaining', async () => {
      const in20Days = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'host@glampick.com',
        role: Role.HOST,
        subscriptionTier: SubscriptionTier.STANDARD,
        subscriptionExpiresAt: in20Days,
      });

      const result = await service.getMySubscription('user-1');
      expect(result.tier).toBe(SubscriptionTier.STANDARD);
      expect(result.isExpired).toBe(false);
      expect(result.daysRemaining).toBe(20);
      expect(result.plan.priceMonthly).toBe(800);
    });

    it('should downgrade to FREE if expired and past 30-day grace period', async () => {
      const pastGraceDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'host@glampick.com',
        role: Role.HOST,
        subscriptionTier: SubscriptionTier.STANDARD,
        subscriptionExpiresAt: pastGraceDate,
      });

      const result = await service.getMySubscription('user-1');
      expect(result.tier).toBe(SubscriptionTier.FREE);
      expect(result.isExpired).toBe(true);
      expect(result.daysRemaining).toBe(0);
    });
  });

  describe('createCheckoutSession', () => {
    it('should create an invoice and return mock checkout url', async () => {
      (prisma.subscriptionInvoice.create as jest.Mock).mockResolvedValue({
        id: 'inv-1',
        tier: SubscriptionTier.STANDARD,
        amount: 800,
        periodMonths: 1,
      });

      const result = await service.createCheckoutSession('user-1', {
        tier: SubscriptionTier.STANDARD,
        periodMonths: 1,
        provider: 'MOCK',
      });

      expect(result.invoiceId).toBe('inv-1');
      expect(result.amount).toBe(800);
      expect(result.checkoutUrl).toBe('/api/subscriptions/mock/success/inv-1');
    });

    it('should throw BadRequestException when trying to purchase FREE plan', async () => {
      await expect(
        service.createCheckoutSession('user-1', {
          tier: SubscriptionTier.FREE,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('confirmPayment', () => {
    it('should activate tier and add 30 days to user subscription', async () => {
      (prisma.subscriptionInvoice.findUnique as jest.Mock).mockResolvedValue({
        id: 'inv-1',
        userId: 'user-1',
        tier: SubscriptionTier.STANDARD,
        amount: 800,
        periodMonths: 1,
        status: PaymentStatus.UNPAID,
        user: {
          id: 'user-1',
          subscriptionTier: SubscriptionTier.FREE,
          subscriptionExpiresAt: null,
        },
      });

      const updatedInvoice = { id: 'inv-1', status: PaymentStatus.PAID };
      (prisma.$transaction as jest.Mock).mockResolvedValue([updatedInvoice]);

      const result = await service.confirmPayment('inv-1');
      expect(result.invoice.status).toBe(PaymentStatus.PAID);
      expect(result.newExpiresAt).toBeDefined();
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });
});

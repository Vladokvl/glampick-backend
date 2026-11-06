import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '@/lib/prisma';
import { Role, SubscriptionTier, PaymentStatus } from '@/generated/prisma/enums';
import { SUBSCRIPTION_PLANS } from './constants/plans.constant';
import { CheckoutSubscriptionDto } from './dto/checkout-subscription.dto';

@Injectable()
export class SubscriptionsService {
  /**
   * 1. Публічний список тарифних планів платформи
   */
  getPlans() {
    return Object.values(SUBSCRIPTION_PLANS);
  }

  /**
   * 2. Отримати статус поточної підписки хоста
   */
  async getMySubscription(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        subscriptionTier: true,
        subscriptionExpiresAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Користувача не знайдено');
    }

    // Для SUPER_ADMIN або при тестовому режимі надається повний необмежений доступ
    if (user.role === Role.SUPER_ADMIN || process.env.DISABLE_SUBSCRIPTIONS === 'true') {
      return {
        tier: SubscriptionTier.EXTENDED,
        rawTier: SubscriptionTier.EXTENDED,
        isExpired: false,
        isInGracePeriod: false,
        isFrozen: false,
        expiresAt: null,
        daysRemaining: 99999,
        plan: SUBSCRIPTION_PLANS[SubscriptionTier.EXTENDED],
      };
    }

    const now = new Date();
    const isExpired = user.subscriptionExpiresAt ? user.subscriptionExpiresAt < now : false;

    // Пільговий буферний період (30 днів після закінчення)
    let isInGracePeriod = false;
    let isFrozen = false;
    let effectiveTier = user.subscriptionTier;

    if (user.subscriptionTier !== SubscriptionTier.FREE && user.subscriptionExpiresAt) {
      const gracePeriodEnd = new Date(user.subscriptionExpiresAt.getTime() + 30 * 24 * 60 * 60 * 1000);
      if (now > user.subscriptionExpiresAt) {
        if (now <= gracePeriodEnd) {
          isInGracePeriod = true;
          effectiveTier = user.subscriptionTier;
        } else {
          isFrozen = true;
          effectiveTier = SubscriptionTier.FREE;
        }
      }
    } else if (user.subscriptionTier === SubscriptionTier.FREE) {
      effectiveTier = SubscriptionTier.FREE;
    }

    const daysRemaining =
      user.subscriptionExpiresAt && !isExpired
        ? Math.max(0, Math.ceil((user.subscriptionExpiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
        : 0;

    return {
      tier: effectiveTier,
      rawTier: user.subscriptionTier,
      isExpired,
      isInGracePeriod,
      isFrozen,
      expiresAt: user.subscriptionExpiresAt,
      daysRemaining,
      plan: SUBSCRIPTION_PLANS[effectiveTier],
    };
  }

  /**
   * 3. Створити сесію оплати обраного тарифу
   */
  async createCheckoutSession(userId: string, dto: CheckoutSubscriptionDto) {
    const plan = SUBSCRIPTION_PLANS[dto.tier];
    if (!plan) {
      throw new BadRequestException('Невірний тариф');
    }

    if (dto.tier === SubscriptionTier.FREE) {
      throw new BadRequestException('Базовий тариф Free є безкоштовним');
    }

    const periodMonths = dto.periodMonths ?? 1;
    const totalAmount = plan.priceMonthly * periodMonths;
    const provider = dto.provider ?? 'MOCK';

    const invoice = await prisma.subscriptionInvoice.create({
      data: {
        userId,
        tier: dto.tier,
        amount: totalAmount,
        currency: 'UAH',
        periodMonths,
        provider,
        status: PaymentStatus.UNPAID,
      },
    });

    // Для Mock-режиму повертаємо локальну адресу симуляції
    const checkoutUrl =
      provider === 'MOCK'
        ? `/api/subscriptions/mock/success/${invoice.id}`
        : `https://pay.mbnk.biz/invoice-${invoice.id}`;

    return {
      invoiceId: invoice.id,
      tier: dto.tier,
      periodMonths,
      amount: totalAmount,
      currency: 'UAH',
      provider,
      checkoutUrl,
    };
  }

  /**
   * 4. Підтвердити оплату інвойсу (оновлює тариф та термін дії)
   */
  async confirmPayment(invoiceId: string) {
    const invoice = await prisma.subscriptionInvoice.findUnique({
      where: { id: invoiceId },
      include: { user: true },
    });

    if (!invoice) {
      throw new NotFoundException('Рахунок на підписку не знайдено');
    }

    if (invoice.status === PaymentStatus.PAID) {
      return {
        message: 'Підписка вже оплачена',
        invoice,
      };
    }

    const now = new Date();
    const currentUserExpiresAt = invoice.user.subscriptionExpiresAt;
    const baseDate =
      currentUserExpiresAt && currentUserExpiresAt > now ? currentUserExpiresAt : now;

    // Додаємо кількість місяців (30 днів на місяць)
    const newExpiresAt = new Date(
      baseDate.getTime() + invoice.periodMonths * 30 * 24 * 60 * 60 * 1000,
    );

    const [updatedInvoice] = await prisma.$transaction([
      prisma.subscriptionInvoice.update({
        where: { id: invoiceId },
        data: {
          status: PaymentStatus.PAID,
          paidAt: now,
        },
      }),
      prisma.user.update({
        where: { id: invoice.userId },
        data: {
          subscriptionTier: invoice.tier,
          subscriptionExpiresAt: newExpiresAt,
        },
      }),
    ]);

    return {
      message: `Тариф ${invoice.tier} успішно активовано до ${newExpiresAt.toISOString()}`,
      invoice: updatedInvoice,
      newExpiresAt,
    };
  }

  /**
   * 5. Історія рахунків та оплат користувача
   */
  async getInvoicesHistory(userId: string) {
    return prisma.subscriptionInvoice.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }
}

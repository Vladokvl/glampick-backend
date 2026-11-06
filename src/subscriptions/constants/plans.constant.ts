import { SubscriptionTier } from '@/generated/prisma/enums';

export interface SubscriptionPlan {
  tier: SubscriptionTier;
  name: string;
  priceMonthly: number; // у гривнях
  maxAccommodations: number; // -1 або 9999 для необмеженої кількості
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionTier, SubscriptionPlan> = {
  [SubscriptionTier.FREE]: {
    tier: SubscriptionTier.FREE,
    name: 'Базовий (Free)',
    priceMonthly: 0,
    maxAccommodations: 999,
    features: [
      '1 купол або котедж',
      'Ручне підтвердження замовлень телефоном',
      'Базовий календар зайнятості',
    ],
  },
  [SubscriptionTier.STANDARD]: {
    tier: SubscriptionTier.STANDARD,
    name: 'Стандарт (Standard)',
    priceMonthly: 800,
    maxAccommodations: 5,
    features: [
      'До 5 котеджів / куполів',
      'Підключення власного еквайрингу Monobank (прийом оплат на ваш ФОП)',
      'Погодинні послуги: чани, сауни, джакузі, мангали',
      'Автоматичні Email-сповіщення гостям через Resend',
      'Живе блокування слотів через WebSockets',
    ],
  },
  [SubscriptionTier.EXTENDED]: {
    tier: SubscriptionTier.EXTENDED,
    name: 'Профі (Extended)',
    priceMonthly: 2000,
    maxAccommodations: 9999,
    features: [
      'Необмежена кількість котеджів та послуг',
      'Підключення власного домену комплексу',
      'Пріоритетне розміщення у каталозі GlamPick',
      'Розширена аналітика завантаженості та виторгу',
      'Персональний менеджер підтримки 24/7',
    ],
  },
};

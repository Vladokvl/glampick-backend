import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PricingEngineService } from './pricing-engine.service';
import { prisma } from '../lib/prisma';
import { DiscountType } from '@/generated/prisma/enums';

jest.mock('../lib/prisma', () => ({
  prisma: {
    accommodation: {
      findUnique: jest.fn(),
    },
    service: {
      findUnique: jest.fn(),
    },
    accommodationService: {
      findUnique: jest.fn(),
    },
  },
}));

describe('PricingEngineService', () => {
  let service: PricingEngineService;

  beforeEach(() => {
    service = new PricingEngineService();
    jest.clearAllMocks();
  });

  const mockAccommodation = {
    id: 'acc-1',
    name: 'Купол Панорамний №1',
    locationId: 'loc-1',
    isActive: true,
    capacityIncluded: 2,
    capacityMax: 4,
    minNights: 1,
    location: {
      id: 'loc-1',
      currency: 'UAH',
      allowDeposit: true,
      depositPercent: 30,
      discounts: [
        {
          id: 'disc-1',
          name: 'Знижка від 3 ночей (-10%)',
          type: DiscountType.LENGTH_OF_STAY,
          discountPercent: 10,
          thresholdValue: 3,
          isActive: true,
        },
      ],
    },
    pricingTemplate: {
      id: 'tmpl-1',
      name: 'Стандартний Купол Тариф',
      pricePerNight: 2000,
      weekendPrice: 2500,
      capacityIncluded: 2,
      extraGuestFee: 300,
      seasons: [],
    },
    seasons: [],
  };

  it('1. Має коректно порахувати 3 ночі (Чт=2000, Пт=2500, Сб=2500), доплату за 1 додаткового гостя (+900), знижку 10% та завдаток 30%', async () => {
    (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(mockAccommodation);

    // Заїзд: Четвер 2026-10-15 -> Виїзд: Неділя 2026-10-18 (3 ночі: Чт, Пт, Сб)
    // Гостей: 3 (включено 2, отже 1 додатковий гість * 300 грн * 3 ночі = 900 грн)
    const result = await service.calculateAccommodationPrice({
      accommodationId: 'acc-1',
      checkIn: '2026-10-15',
      checkOut: '2026-10-18',
      guestCount: 3,
    });

    expect(result.nightsCount).toBe(3);
    expect(result.guestCount).toBe(3);

    // Базові ночі: Чт(2000) + Пт(2500) + Сб(2500) = 7000 грн
    expect(result.baseNightsTotal).toBe(7000);

    // Доплата за людей: 1 * 300 * 3 = 900 грн
    expect(result.extraGuestsTotal).toBe(900);

    // Підсумок до знижок: 7000 + 900 = 7900 грн
    expect(result.subtotal).toBe(7900);

    // Знижка за 3 ночі: -10% від 7900 = 790 грн
    expect(result.totalDiscountAmount).toBe(790);
    expect(result.discounts).toHaveLength(1);
    expect(result.discounts[0].name).toBe('Знижка від 3 ночей (-10%)');

    // Фінал: 7900 - 790 = 7110 грн
    expect(result.totalPrice).toBe(7110);

    // Завдаток 30% від 7110 = 2133 грн
    expect(result.allowDeposit).toBe(true);
    expect(result.depositPercent).toBe(30);
    expect(result.depositAmount).toBe(2133);

    // Перевірка поденної розбивки
    expect(result.days).toHaveLength(3);
    expect(result.days[0].date).toBe('2026-10-15');
    expect(result.days[0].isWeekend).toBe(false);
    expect(result.days[0].appliedPrice).toBe(2000);

    expect(result.days[1].date).toBe('2026-10-16');
    expect(result.days[1].isWeekend).toBe(true);
    expect(result.days[1].appliedPrice).toBe(2500);

    expect(result.days[2].date).toBe('2026-10-17');
    expect(result.days[2].isWeekend).toBe(true);
    expect(result.days[2].appliedPrice).toBe(2500);
  });

  it('2. Має викидати помилку, якщо checkIn пізніше або дорівнює checkOut', async () => {
    await expect(
      service.calculateAccommodationPrice({
        accommodationId: 'acc-1',
        checkIn: '2026-10-18',
        checkOut: '2026-10-15',
        guestCount: 2,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('3. Має викидати помилку, якщо кількість гостей перевищує capacityMax', async () => {
    (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(mockAccommodation);

    await expect(
      service.calculateAccommodationPrice({
        accommodationId: 'acc-1',
        checkIn: '2026-10-15',
        checkOut: '2026-10-18',
        guestCount: 5, // ліміт 4
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('4. Має викидати NotFoundException, якщо будиночок не знайдено', async () => {
    (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.calculateAccommodationPrice({
        accommodationId: 'non-existing',
        checkIn: '2026-10-15',
        checkOut: '2026-10-18',
        guestCount: 2,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  const mockService = {
    id: 'srv-1',
    name: 'Карпатський Чан на дровах',
    category: 'HOT_TUB',
    locationId: 'loc-1',
    basePrice: 1500,
    durationMinutes: 120,
    pricePerExtraHour: 500,
    isStandalone: true,
    isActive: true,
    location: {
      id: 'loc-1',
      currency: 'UAH',
    },
    options: [
      {
        id: 'opt-1',
        name: 'Дубовий віник',
        price: 200,
        isActive: true,
      },
      {
        id: 'opt-2',
        name: 'Аромамасла',
        price: 150,
        isActive: true,
      },
    ],
  };

  it('5. Послуга з вулиці (Standalone): 120 хв база (1500) + 60 хв додатково (500) + віник (200) = 2200 грн', async () => {
    (prisma.service.findUnique as jest.Mock).mockResolvedValue(mockService);

    const result = await service.calculateServicePrice({
      serviceId: 'srv-1',
      startTime: '2026-10-15T18:00:00.000Z',
      durationMinutes: 180, // 3 години (1 додаткова)
      optionIds: ['opt-1'],
    });

    expect(result.serviceName).toBe('Карпатський Чан на дровах');
    expect(result.isUnlimitedTime).toBe(false);
    expect(result.basePrice).toBe(1500);
    expect(result.extraHours).toBe(1);
    expect(result.extraHoursPrice).toBe(500);
    expect(result.optionsTotal).toBe(200);
    expect(result.totalPrice).toBe(2200);
  });

  it('6. Безлімітний чан на обраний день для мешканців котеджу: фіксована ціна, 0 доплат за години', async () => {
    (prisma.service.findUnique as jest.Mock).mockResolvedValue(mockService);
    (prisma.accommodationService.findUnique as jest.Mock).mockResolvedValue({
      accommodationId: 'acc-1',
      serviceId: 'srv-1',
      specialPrice: 1000,
      isFreeWithStay: false,
      isUnlimitedTime: true,
    });

    const result = await service.calculateServicePrice({
      serviceId: 'srv-1',
      accommodationId: 'acc-1',
      stayCheckIn: '2026-10-15T14:00:00.000Z',
      stayCheckOut: '2026-10-18T11:00:00.000Z',
      bookingDate: '2026-10-16', // в межах проживання
      durationMinutes: 300, // користувач сидить хоч 5 годин
      optionIds: ['opt-1', 'opt-2'], // 200 + 150 = 350
    });

    expect(result.isUnlimitedTime).toBe(true);
    expect(result.specialPriceApplied).toBe(true);
    expect(result.basePrice).toBe(1000);
    expect(result.extraHours).toBe(0); // бо безліміт!
    expect(result.extraHoursPrice).toBe(0);
    expect(result.optionsTotal).toBe(350);
    expect(result.totalPrice).toBe(1350); // 1000 + 350
  });

  it('7. Чан безкоштовно включений у проживання: ціна сеансу 0 грн, сплачуються лише платні опції', async () => {
    (prisma.service.findUnique as jest.Mock).mockResolvedValue(mockService);
    (prisma.accommodationService.findUnique as jest.Mock).mockResolvedValue({
      accommodationId: 'acc-1',
      serviceId: 'srv-1',
      specialPrice: null,
      isFreeWithStay: true,
      isUnlimitedTime: true,
    });

    const result = await service.calculateServicePrice({
      serviceId: 'srv-1',
      accommodationId: 'acc-1',
      stayCheckIn: '2026-10-15T14:00:00.000Z',
      stayCheckOut: '2026-10-18T11:00:00.000Z',
      bookingDate: '2026-10-16',
      optionIds: ['opt-1'],
    });

    expect(result.isFreeWithStay).toBe(true);
    expect(result.basePrice).toBe(0);
    expect(result.optionsTotal).toBe(200);
    expect(result.totalPrice).toBe(200); // тільки за віник
  });

  it('8. Має викидати помилку, якщо час слоту виходить за межі дат проживання', async () => {
    (prisma.service.findUnique as jest.Mock).mockResolvedValue(mockService);
    (prisma.accommodationService.findUnique as jest.Mock).mockResolvedValue({
      accommodationId: 'acc-1',
      serviceId: 'srv-1',
      isUnlimitedTime: false,
    });

    await expect(
      service.calculateServicePrice({
        serviceId: 'srv-1',
        accommodationId: 'acc-1',
        stayCheckIn: '2026-10-15T14:00:00.000Z',
        stayCheckOut: '2026-10-18T11:00:00.000Z',
        startTime: '2026-10-15T10:00:00.000Z', // до заселення о 14:00!
        durationMinutes: 120,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

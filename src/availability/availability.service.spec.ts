import { AvailabilityService } from './availability.service';
import { PricingEngineService } from '@/pricing/pricing-engine.service';
import { prisma } from '../lib/prisma';
import { OrderStatus } from '@/generated/prisma/enums';

jest.mock('../lib/prisma', () => ({
  prisma: {
    accommodation: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    service: {
      findUnique: jest.fn(),
    },
    orderItem: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    blackoutDate: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  },
}));

describe('AvailabilityService', () => {
  let service: AvailabilityService;
  let pricingEngine: PricingEngineService;

  beforeEach(() => {
    pricingEngine = new PricingEngineService();
    service = new AvailabilityService(pricingEngine);
    jest.clearAllMocks();
  });

  const mockAccommodation = {
    id: 'acc-1',
    name: 'Купол Панорамний №1',
    locationId: 'loc-1',
    sharedAssetId: 'asset-1',
    minNights: 1,
    location: {
      id: 'loc-1',
      workStartHour: 9,
      workEndHour: 21,
    },
    pricingTemplate: {
      id: 'tmpl-1',
      pricePerNight: 2000,
      weekendPrice: 2500,
      seasons: [],
    },
    seasons: [],
  };

  it('1. Місячний календар для житла: має згенерувати 31 день для жовтня 2026 та позначити зайняті дні', async () => {
    (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(mockAccommodation);

    // Імітуємо замовлення на 15-17 жовтня
    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'item-1',
        accommodationId: 'acc-1',
        blockStartTime: new Date('2026-10-15T14:00:00.000Z'),
        blockEndTime: new Date('2026-10-17T11:00:00.000Z'),
        order: { status: OrderStatus.CONFIRMED },
      },
    ]);

    // Імітуємо ремонт на 25 жовтня
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'blackout-1',
        accommodationId: 'acc-1',
        startDate: new Date('2026-10-25T00:00:00.000Z'),
        endDate: new Date('2026-10-25T23:59:59.000Z'),
      },
    ]);

    const days = await service.getAccommodationMonthCalendar({
      accommodationId: 'acc-1',
      year: 2026,
      month: 10,
    });

    expect(days).toHaveLength(31);

    // 1-ше жовтня має бути вільне з базовою ціною
    const day1 = days.find((d) => d.date === '2026-10-01');
    expect(day1?.isAvailable).toBe(true);
    expect(day1?.price).toBe(2000);

    // 15-те жовтня зайняте бронюванням
    const day15 = days.find((d) => d.date === '2026-10-15');
    expect(day15?.isAvailable).toBe(false);
    expect(day15?.reason).toBe('BOOKED');

    // 25-те жовтня на ремонті
    const day25 = days.find((d) => d.date === '2026-10-25');
    expect(day25?.isAvailable).toBe(false);
    expect(day25?.reason).toBe('BLACKOUT');
  });

  it('2. Генерація слотів послуги: має виявити зайнятість через SharedAsset', async () => {
    const mockService = {
      id: 'srv-1',
      name: 'Чан на терасі',
      locationId: 'loc-1',
      sharedAssetId: 'asset-platform-1',
      durationMinutes: 120, // 2 години
      bufferBeforeMin: 30,
      bufferAfterMin: 30,
      minNoticeHours: 0,
      basePrice: 1500,
      location: {
        id: 'loc-1',
        workStartHour: 10,
        workEndHour: 18,
      },
    };

    (prisma.service.findUnique as jest.Mock).mockResolvedValue(mockService);
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([]);

    // Імітуємо що інша послуга (наприклад Джакузі srv-2) зайняла цей самий sharedAsset о 12:30
    const targetDate = new Date(2026, 9, 20); // 20 жовтня 2026
    const conflictStart = new Date(2026, 9, 20, 12, 30, 0); // 12:30 (якраз після 30-хв буфера першого слота)
    const conflictEnd = new Date(2026, 9, 20, 15, 0, 0); // 15:00

    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'item-conflict',
        serviceId: 'srv-2', // інша послуга!
        sharedAssetId: 'asset-platform-1',
        blockStartTime: conflictStart,
        blockEndTime: conflictEnd,
        order: { status: OrderStatus.CONFIRMED },
      },
    ]);

    const slots = await service.getServiceDaySlots({
      serviceId: 'srv-1',
      date: '2026-10-20',
    });

    expect(slots.length).toBeGreaterThan(0);

    // Перший слот о 10:00 (10:00 - 12:00) повинен бути вільний
    expect(slots[0].timeFormatted).toBe('10:00 - 12:00');
    expect(slots[0].isAvailable).toBe(true);

    // Другий слот о 12:30 (12:30 - 14:30) має бути заблокований через спільний ресурс!
    const conflictSlot = slots.find((s) => s.timeFormatted.startsWith('12:30'));
    if (conflictSlot) {
      expect(conflictSlot.isAvailable).toBe(false);
      expect(conflictSlot.reason).toBe('SHARED_ASSET_BUSY');
    }
  });

  it('3. Пошук вільних будиночків на діапазон дат (Flow 1): віддає лише вільні з прорахованою ціною', async () => {
    const accFree = {
      id: 'acc-free',
      name: 'Вільний Купол',
      locationId: 'loc-1',
      capacityIncluded: 2,
      capacityMax: 4,
      minNights: 1,
      checkInTime: '14:00',
      checkOutTime: '11:00',
      description: null,
      images: [],
      bedrooms: 1,
      area: 35,
    };

    const accBusy = {
      id: 'acc-busy',
      name: 'Зайнятий Купол',
      locationId: 'loc-1',
      capacityIncluded: 2,
      capacityMax: 4,
      minNights: 1,
      checkInTime: '14:00',
      checkOutTime: '11:00',
      description: null,
      images: [],
      bedrooms: 1,
      area: 35,
    };

    (prisma.accommodation.findMany as jest.Mock).mockResolvedValue([accFree, accBusy]);

    // acc-busy має перетин у замовленні
    (prisma.orderItem.findFirst as jest.Mock).mockImplementation(({ where }) => {
      if (where.OR && where.OR.some((cond: any) => cond.accommodationId === 'acc-busy')) {
        return Promise.resolve({ id: 'item-busy' });
      }
      return Promise.resolve(null);
    });

    (prisma.blackoutDate.findFirst as jest.Mock).mockResolvedValue(null);

    // Мокаємо прорахунок ціни
    jest.spyOn(pricingEngine, 'calculateAccommodationPrice').mockResolvedValue({
      accommodationId: 'acc-free',
      accommodationName: 'Вільний Купол',
      locationId: 'loc-1',
      currency: 'UAH',
      checkIn: '2026-10-15',
      checkOut: '2026-10-17',
      nightsCount: 2,
      guestCount: 2,
      capacityIncluded: 2,
      capacityMax: 4,
      baseNightsTotal: 4000,
      extraGuestsTotal: 0,
      subtotal: 4000,
      discounts: [],
      totalDiscountAmount: 0,
      totalPrice: 4000,
      allowDeposit: true,
      depositPercent: 30,
      depositAmount: 1200,
      days: [],
    });

    const results = await service.searchAccommodations({
      locationId: 'loc-1',
      checkIn: '2026-10-15',
      checkOut: '2026-10-17',
      guestCount: 2,
    });

    // Має знайти лише 1 вільний будиночок (acc-free)
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('acc-free');
    expect(results[0].pricing.totalPrice).toBe(4000);
    expect(results[0].pricing.depositAmount).toBe(1200);
  });
});

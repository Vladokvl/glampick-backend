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

  it('1. Місячний календар для житла: має згенерувати 30 днів для листопада 2026 та позначити зайняті дні', async () => {
    (prisma.accommodation.findUnique as jest.Mock).mockResolvedValue(mockAccommodation);

    // Імітуємо замовлення на 15-17 листопада
    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'item-1',
        accommodationId: 'acc-1',
        blockStartTime: new Date('2026-11-15T14:00:00.000Z'),
        blockEndTime: new Date('2026-11-17T11:00:00.000Z'),
        order: { status: OrderStatus.CONFIRMED },
      },
    ]);

    // Імітуємо ремонт на 25 листопада
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'blackout-1',
        accommodationId: 'acc-1',
        startDate: new Date('2026-11-25T00:00:00.000Z'),
        endDate: new Date('2026-11-25T23:59:59.000Z'),
      },
    ]);

    const days = await service.getAccommodationMonthCalendar({
      accommodationId: 'acc-1',
      year: 2026,
      month: 11,
    });

    expect(days).toHaveLength(30);

    // 19-те листопада (четвер) має бути вільне з базовою ціною
    const day19 = days.find((d) => d.date === '2026-11-19');
    expect(day19?.isAvailable).toBe(true);
    expect(day19?.price).toBe(2000);

    // 20-те листопада (п'ятниця) - вихідний тариф
    const day20 = days.find((d) => d.date === '2026-11-20');
    expect(day20?.isAvailable).toBe(true);
    expect(day20?.price).toBe(2500);

    // 15-те листопада зайняте бронюванням
    const day15 = days.find((d) => d.date === '2026-11-15');
    expect(day15?.isAvailable).toBe(false);
    expect(day15?.reason).toBe('BOOKED');

    // 25-те листопада на ремонті
    const day25 = days.find((d) => d.date === '2026-11-25');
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

    // Імітуємо що інша послуга (наприклад Джакузі srv-2) зайняла цей самий sharedAsset о 12:30 20 листопада 2026
    const conflictStart = new Date(2026, 10, 20, 12, 30, 0); // 12:30
    const conflictEnd = new Date(2026, 10, 20, 15, 0, 0); // 15:00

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
      date: '2026-11-20',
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

  it('4. Сітка слотів SHALASH (2 год сеанс + 60 хв прибирання): бронювання 13:00-15:00 не блокує сусідні слоти 10:00-12:00 та 16:00-18:00', async () => {
    const shalashChan = {
      id: '44444444-4444-4444-8444-444444444401',
      name: 'Чан (Будинок №1)',
      locationId: '11111111-1111-4111-8111-111111111111',
      sharedAssetId: '22222222-2222-4222-8222-222222222201',
      durationMinutes: 120,
      bufferBeforeMin: 60,
      bufferAfterMin: 60,
      minNoticeHours: 0,
      basePrice: 2000,
      location: {
        id: '11111111-1111-4111-8111-111111111111',
        workStartHour: 10,
        workEndHour: 22,
      },
    };

    (prisma.service.findUnique as jest.Mock).mockResolvedValue(shalashChan);
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([]);

    // Заброньовано слот 13:00 - 15:00 (технічний блок: 13:00 - 16:00 на 20 листопада 2026)
    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'item-13-15',
        serviceId: '44444444-4444-4444-8444-444444444401',
        sharedAssetId: '22222222-2222-4222-8222-222222222201',
        blockStartTime: new Date(2026, 10, 20, 13, 0, 0),
        blockEndTime: new Date(2026, 10, 20, 16, 0, 0),
        order: { status: OrderStatus.CONFIRMED },
      },
    ]);

    const slots = await service.getServiceDaySlots({
      serviceId: '44444444-4444-4444-8444-444444444401',
      date: '2026-11-20',
    });

    expect(slots.map((s) => ({ time: s.timeFormatted, isAvailable: s.isAvailable }))).toEqual([
      { time: '10:00 - 12:00', isAvailable: true },
      { time: '13:00 - 15:00', isAvailable: false },
      { time: '16:00 - 18:00', isAvailable: true },
      { time: '19:00 - 21:00', isAvailable: true },
    ]);
  });

  it('5. Режим А (FIXED_SLOTS): генерує слоти строго за фіксованими годинами власника', async () => {
    const fixedService = {
      id: 'srv-fixed-1',
      name: 'Джакузі сеанси',
      locationId: 'loc-1',
      sharedAssetId: 'asset-1',
      durationMinutes: 120,
      bufferBeforeMin: 30,
      bufferAfterMin: 30,
      minNoticeHours: 0,
      basePrice: 1500,
      slotMode: 'FIXED_SLOTS',
      fixedSlotTimes: ['10:00', '14:00', '18:00'],
      location: {
        id: 'loc-1',
        workStartHour: 9,
        workEndHour: 22,
      },
    };

    (prisma.service.findUnique as jest.Mock).mockResolvedValue(fixedService);
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([]);

    const slots = await service.getServiceDaySlots({
      serviceId: 'srv-fixed-1',
      date: '2026-11-20',
    });

    expect(slots.map((s) => s.timeFormatted)).toEqual([
      '10:00 - 12:00',
      '14:00 - 16:00',
      '18:00 - 20:00',
    ]);
    expect(slots.every((s) => s.isAvailable)).toBe(true);
  });

  it('6. Режим Б (DYNAMIC_STEP) з подвійним буфером: бронь 11:30-13:30 (буфери 60+60) робить наступним слотом 15:30', async () => {
    const dynamicService = {
      id: 'srv-dyn-1',
      name: 'Чан гнучкий графік',
      locationId: 'loc-1',
      sharedAssetId: 'asset-1',
      durationMinutes: 120,
      bufferBeforeMin: 60,
      bufferAfterMin: 60,
      minNoticeHours: 0,
      basePrice: 2000,
      pricePerExtraHour: 500,
      slotMode: 'DYNAMIC_STEP',
      slotStepMinutes: 30, // кожні 30 хв
      location: {
        id: 'loc-1',
        workStartHour: 10,
        workEndHour: 22,
      },
    };

    (prisma.service.findUnique as jest.Mock).mockResolvedValue(dynamicService);
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([]);

    // Існуюча бронь: 11:30 - 13:30 (миється до 14:30)
    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'item-1130',
        serviceId: 'srv-dyn-1',
        sharedAssetId: 'asset-1',
        blockStartTime: new Date(2026, 10, 20, 11, 30, 0),
        blockEndTime: new Date(2026, 10, 20, 14, 30, 0),
        order: { status: OrderStatus.CONFIRMED },
      },
    ]);

    const slots = await service.getServiceDaySlots({
      serviceId: 'srv-dyn-1',
      date: '2026-11-20',
    });

    // Слот 13:30 та 14:00 не повинні бути доступні (бо чан миється і потребує 60 хв нової розтопки)
    const slot1330 = slots.find((s) => s.timeFormatted.startsWith('13:30'));
    const slot1400 = slots.find((s) => s.timeFormatted.startsWith('14:00'));
    const slot1430 = slots.find((s) => s.timeFormatted.startsWith('14:30'));
    const slot1500 = slots.find((s) => s.timeFormatted.startsWith('15:00'));
    const slot1530 = slots.find((s) => s.timeFormatted.startsWith('15:30'));

    expect(slot1330?.isAvailable).toBe(false);
    expect(slot1400?.isAvailable).toBe(false);
    expect(slot1430?.isAvailable).toBe(false);
    expect(slot1500?.isAvailable).toBe(false);

    // О 15:30 (14:30 + 60 хв розтопки) чан повністю готовий для нового клієнта!
    expect(slot1530?.isAvailable).toBe(true);
  });

  it('7. Вибір додаткових годин (durationMinutes = 180): перераховує ціну з pricePerExtraHour', async () => {
    const shalashChan = {
      id: '44444444-4444-4444-8444-444444444401',
      name: 'Чан (Будинок №1)',
      locationId: 'loc-1',
      sharedAssetId: 'asset-1',
      durationMinutes: 120, // базова 2 год
      bufferBeforeMin: 60,
      bufferAfterMin: 60,
      minNoticeHours: 0,
      basePrice: 2000,
      pricePerExtraHour: 500, // +500 грн/год
      location: {
        id: 'loc-1',
        workStartHour: 10,
        workEndHour: 22,
      },
    };

    (prisma.service.findUnique as jest.Mock).mockResolvedValue(shalashChan);
    (prisma.blackoutDate.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.orderItem.findMany as jest.Mock).mockResolvedValue([]);

    const slots = await service.getServiceDaySlots({
      serviceId: '44444444-4444-4444-8444-444444444401',
      date: '2026-11-20',
      durationMinutes: 180, // 3 години
    });

    expect(slots[0].durationMinutes).toBe(180);
    expect(slots[0].timeFormatted).toBe('10:00 - 13:00');
    // 2000 базова + 500 дод. година = 2500 грн
    expect(slots[0].price).toBe(2500);
  });
});


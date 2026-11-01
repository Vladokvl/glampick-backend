import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma';
import {
  Role,
  SubscriptionTier,
  ServiceCategory,
  SlotGenerationMode,
} from '../src/generated/prisma/enums';

export const SHALASH_IDS = {
  location: '11111111-1111-4111-8111-111111111111',
  assetHouse1: '22222222-2222-4222-8222-222222222201',
  assetHouse2: '22222222-2222-4222-8222-222222222202',
  house1: '33333333-3333-4333-8333-333333333301',
  house2: '33333333-3333-4333-8333-333333333302',
  chan1: '44444444-4444-4444-8444-444444444401',
  chan2: '44444444-4444-4444-8444-444444444402',
  jacuzzi2: '44444444-4444-4444-8444-444444444403',
  template: '55555555-5555-4555-8555-555555555501',
};

const CHAN_OPTIONS = [
  { suffix: '01', name: 'Хвоя + лаванда', price: 1000 },
  { suffix: '02', name: 'Молочний чан із медом', price: 1200 },
  { suffix: '03', name: 'Молочний чан з апельсинами та грейпфрутами', price: 2000 },
  { suffix: '04', name: 'Молочний чан із квітами (троянда)', price: 1800 },
  { suffix: '05', name: 'Молочний чан із квітами (лаванда)', price: 1500 },
  { suffix: '06', name: 'Цитрусовий мікс (апельсини, лимони, грейпфрут)', price: 1500 },
  { suffix: '07', name: 'Романтичне оформлення чану (пелюстки + свічки)', price: 2500 },
];

async function main() {
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_SEED_IN_PROD) {
    console.error('⛔ FATAL: Seeding is strictly prohibited in production environment to prevent data loss!');
    process.exit(1);
  }

  console.log('🧹 Повне очищення бази даних...');
  await prisma.orderItemOption.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.blackoutDate.deleteMany();
  await prisma.discountRule.deleteMany();
  await prisma.seasonalRate.deleteMany();
  await prisma.accommodationService.deleteMany();
  await prisma.serviceOption.deleteMany();
  await prisma.service.deleteMany();
  await prisma.accommodation.deleteMany();
  await prisma.pricingTemplate.deleteMany();
  await prisma.sharedAsset.deleteMany();
  await prisma.location.deleteMany();
  await prisma.subscriptionInvoice.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
  console.log('✅ Базу даних повністю очищено.');

  // 1. Супер-адміністратор
  const adminEmail = process.env.SUPER_ADMIN_EMAIL || 'admin@glampick.com';
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD || 'AdminSuperPassword123!';
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.create({
    data: {
      email: adminEmail,
      passwordHash: adminPasswordHash,
      name: 'Super Administrator',
      role: Role.SUPER_ADMIN,
      subscriptionTier: SubscriptionTier.EXTENDED,
    },
  });
  console.log('👤 Створено Super Admin: ' + admin.email);

  // 2. Власник локації SHALASH (Host)
  const hostPasswordHash = await bcrypt.hash('Password123!', 10);
  const host = await prisma.user.create({
    data: {
      email: 'host@glampick.ua',
      passwordHash: hostPasswordHash,
      name: 'SHALASH (Адміністрація)',
      phone: '+380958094743',
      role: Role.HOST,
      subscriptionTier: SubscriptionTier.STANDARD,
      subscriptionExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  });
  console.log('👤 Створено власника SHALASH: ' + host.email);

  // 3. Тестовий Гість
  const guestPasswordHash = await bcrypt.hash('GuestPassword123!', 10);
  const guest = await prisma.user.create({
    data: {
      email: 'guest@glampick.ua',
      passwordHash: guestPasswordHash,
      name: 'Владислав Гість',
      phone: '+380958094743',
      role: Role.GUEST,
      subscriptionTier: SubscriptionTier.FREE,
    },
  });
  console.log('👤 Створено тестового гостя: ' + guest.email);

  // 4. Єдина локація: SHALASH
  const location = await prisma.location.create({
    data: {
      id: SHALASH_IDS.location,
      ownerId: host.id,
      name: 'SHALASH',
      description:
        'Комплекс заміського відпочинку SHALASH — два затишні будиночки до 6 осіб із власними басейнами, гарячими чанами та джакузі. У вартість проживання входить: користування мангальною зоною (дрова, шампури, решітка надаються), повністю обладнана кухня (плита, чайник, холодильник, мікрохвильовка, кавоварка, чай, кава, спеції, олія, оцет, посуд для приготування та сервірування їжі), душова кімната (рушники, фен, гель для душу), швидкісний інтернет, простора TV-зона та генератор, який працює під час відключення світла.',
      city: 'Закарпаття',
      address: 'Комплекс відпочинку SHALASH (@_______shalash_______)',
      phone: '+380958094743',
      timezone: 'Europe/Kyiv',
      currency: 'UAH',
      workStartHour: 10,
      workEndHour: 22,
      maxDaysInAdvance: 180,
      allowManualBooking: true,
      allowDeposit: true,
      depositPercent: 30,
      freeCancellationHours: 24,
      cancellationPolicyText:
        'Безкоштовне скасування бронювання можливе не пізніше ніж за 24 години до часу заїзду або початку сеансу чану. Якщо до початку залишилося менше 24 годин, будь ласка, зв’яжіться з адміністрацією комплексу за телефоном.',
      isPublished: true,
      images: [
        'https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=1600&q=80',
        'https://images.unsplash.com/photo-1587061949409-02df41d5e562?auto=format&fit=crop&w=1600&q=80',
        'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80',
      ],
    },
  });
  console.log('🏡 Створено локацію: ' + location.name);

  // 5. Спільні фізичні ресурси (Shared Assets)
  const assetHouse1 = await prisma.sharedAsset.create({
    data: {
      id: SHALASH_IDS.assetHouse1,
      locationId: location.id,
      name: 'Будинок №1 (A-Frame) та чаша чану №1',
    },
  });

  const assetHouse2 = await prisma.sharedAsset.create({
    data: {
      id: SHALASH_IDS.assetHouse2,
      locationId: location.id,
      name: 'Будинок №2 та універсальна чаша Чан/Джакузі №2',
    },
  });

  // 6. Шаблон тарифу на проживання
  const houseTemplate = await prisma.pricingTemplate.create({
    data: {
      id: SHALASH_IDS.template,
      locationId: location.id,
      name: 'Тариф SHALASH: 2 особи / 3500 грн (+500 грн за особу)',
      pricePerNight: 3500,
      weekendPrice: 3500,
      capacityIncluded: 2,
      extraGuestFee: 500,
    },
  });

  // 7. Будиночки (Accommodations) — 2 шт.
  const house1 = await prisma.accommodation.create({
    data: {
      id: SHALASH_IDS.house1,
      locationId: location.id,
      name: 'Будинок №1 (A-Frame з чаном)',
      description:
        'Двоповерховий будиночок A-Frame місткістю до 6 осіб з ночівлею (2 двоспальні ліжка + розкладний диван). Дітки до 6 років — безкоштовно, кожна наступна особа +500 грн (з ночівлею або без). У вартість входить: басейн без підігріву, вулична альтанка біля басейну, шезлонги, мангальна зона (дрова, решітка, шампури), сервіровка столу, усі електроприлади (плита, чайник, холодильник, мікрохвильовка, кавоварка, чай, кава, спеції, олія, оцет), душова кімната (рушники, фен, гель для душу), швидкісний інтернет, TV-зона та генератор на час відключень світла. Чан біля будиночка: +2000 грн / безлім на вечір.',
      area: 65,
      bedrooms: 2,
      capacityIncluded: 2,
      capacityMax: 6,
      pricePerNight: 3500,
      weekendPrice: 3500,
      extraGuestFee: 500,
      checkInTime: '14:00',
      checkOutTime: '11:00',
      cleaningBufferMin: 180,
      minNights: 1,
      minNoticeHours: 2,
      blockServicesFullCheckInDay: true,
      pricingTemplateId: houseTemplate.id,
      sharedAssetId: assetHouse1.id,
      isActive: true,
      images: [
        'https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=80',
      ],
    },
  });

  const house2 = await prisma.accommodation.create({
    data: {
      id: SHALASH_IDS.house2,
      locationId: location.id,
      name: 'Будинок №2 (Будиночок з чаном / джакузі)',
      description:
        'Затишний будиночок місткістю до 6 осіб з ночівлею (2 двоспальні ліжка + розкладний диван) та універсальною купіллю, яку можна замовити як гарячий чан або джакузі. Дітки до 6 років — безкоштовно, кожна наступна особа +500 грн (з ночівлею або без). У вартість входить: басейн без підігріву, шезлонги, мангальна зона (дрова, решітка, шампури), сервіровка столу, повністю обладнана кухня (плита, чайник, холодильник, мікрохвильовка, кавоварка, чай, кава, спеції, олія, оцет), душова кімната (рушники, фен, гель для душу), швидкісний інтернет, простора TV-зона та генератор під час відключень світла. Чан: +2000 грн / безлім на вечір, Джакузі: +3000 грн / безлім на вечір.',
      area: 60,
      bedrooms: 2,
      capacityIncluded: 2,
      capacityMax: 6,
      pricePerNight: 3500,
      weekendPrice: 3500,
      extraGuestFee: 500,
      checkInTime: '14:00',
      checkOutTime: '11:00',
      cleaningBufferMin: 180,
      minNights: 1,
      minNoticeHours: 2,
      blockServicesFullCheckInDay: true,
      pricingTemplateId: houseTemplate.id,
      sharedAssetId: assetHouse2.id,
      isActive: true,
      images: [
        'https://images.unsplash.com/photo-1587061949409-02df41d5e562?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1542718610-a1d656d1884c?auto=format&fit=crop&w=1200&q=80',
      ],
    },
  });
  console.log('🏠 Створено 2 будиночки: ' + house1.name + ' та ' + house2.name);

  // 8. Послуги (Services): Чан №1, Чан №2, Джакузі №2
  const chan1Service = await prisma.service.create({
    data: {
      id: SHALASH_IDS.chan1,
      locationId: location.id,
      category: ServiceCategory.HOT_TUB,
      name: 'Чан (Будинок №1)',
      description:
        '2 години — до 6 осіб / 2000 грн (кожна наступна особа +500 грн, кожна наступна година +500 грн). Для гостей Будинку №1 — 2000 грн / безлім на вечір! У вартість входить: користування басейном, мангальна зона (дрова, шампури, решітка надаються), рушники, вуличні тапочки, користування будиночком (окрім спальних кімнат), посуд, усі електроприлади, чай та кава.',
      basePrice: 2000,
      durationMinutes: 120,
      pricePerExtraHour: 500,
      capacityMax: 6,
      sharedAssetId: assetHouse1.id,
      bufferBeforeMin: 60,
      bufferAfterMin: 60,
      minNoticeHours: 2,
      slotMode: SlotGenerationMode.DYNAMIC_STEP,
      slotStepMinutes: 60,
      fixedSlotTimes: ['10:00', '14:00', '18:00'],
      isStandalone: true,
      isActive: true,
      images: [
        'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=80',
      ],
    },
  });

  for (const opt of CHAN_OPTIONS) {
    await prisma.serviceOption.create({
      data: {
        id: `66666666-6666-4666-8666-6666666661${opt.suffix}`,
        serviceId: chan1Service.id,
        name: opt.name,
        price: opt.price,
        isRequired: false,
        isActive: true,
      },
    });
  }

  const chan2Service = await prisma.service.create({
    data: {
      id: SHALASH_IDS.chan2,
      locationId: location.id,
      category: ServiceCategory.HOT_TUB,
      name: 'Чан (Будинок №2)',
      description:
        '2 години — до 6 осіб / 2000 грн (кожна наступна особа +500 грн, кожна наступна година +500 грн). Для гостей Будинку №2 — 2000 грн / безлім на вечір! У вартість входить: користування басейном, мангальна зона (дрова, шампури, решітка надаються), рушники, вуличні тапочки, користування будиночком (окрім спальних кімнат), посуд, усі електроприлади, чай та кава.',
      basePrice: 2000,
      durationMinutes: 120,
      pricePerExtraHour: 500,
      capacityMax: 6,
      sharedAssetId: assetHouse2.id,
      bufferBeforeMin: 60,
      bufferAfterMin: 60,
      minNoticeHours: 2,
      slotMode: SlotGenerationMode.DYNAMIC_STEP,
      slotStepMinutes: 60,
      fixedSlotTimes: ['10:00', '14:00', '18:00'],
      isStandalone: true,
      isActive: true,
      images: [
        'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=80',
      ],
    },
  });

  for (const opt of CHAN_OPTIONS) {
    await prisma.serviceOption.create({
      data: {
        id: `66666666-6666-4666-8666-6666666662${opt.suffix}`,
        serviceId: chan2Service.id,
        name: opt.name,
        price: opt.price,
        isRequired: false,
        isActive: true,
      },
    });
  }

  const jacuzzi2Service = await prisma.service.create({
    data: {
      id: SHALASH_IDS.jacuzzi2,
      locationId: location.id,
      category: ServiceCategory.HOT_TUB,
      name: 'Джакузі (Будинок №2)',
      description:
        '2 години — до 6 осіб / 3000 грн (кожна наступна особа +500 грн, кожна наступна година +700 грн). Для гостей Будинку №2 — 3000 грн / безлім на вечір! У вартість входить: користування басейном, мангальна зона (дрова, шампури, решітка надаються), рушники, вуличні тапочки, користування будиночком (окрім спальних кімнат), посуд, усі електроприлади, чай та кава.',
      basePrice: 3000,
      durationMinutes: 120,
      pricePerExtraHour: 700,
      capacityMax: 6,
      sharedAssetId: assetHouse2.id,
      bufferBeforeMin: 60,
      bufferAfterMin: 60,
      minNoticeHours: 2,
      slotMode: SlotGenerationMode.DYNAMIC_STEP,
      slotStepMinutes: 60,
      fixedSlotTimes: ['10:00', '14:00', '18:00'],
      isStandalone: true,
      isActive: true,
      images: [
        'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1200&q=80',
      ],
    },
  });

  await prisma.serviceOption.create({
    data: {
      id: '66666666-6666-4666-8666-666666666301',
      serviceId: jacuzzi2Service.id,
      name: 'Піна до джакузі',
      price: 300,
      isRequired: false,
      isActive: true,
    },
  });
  console.log('♨️ Створено 3 послуги з опціями (Чан №1, Чан №2, Джакузі №2).');

  const DEFAULT_USAGE_RULES =
    '1 вечірня розтопка на оплачену добу (готовність за вибором з 16:00 до 20:00, користування без обмеження часу до кінця вечора).';

  // 9. Прив'язка послуг до будиночків (Add-ons: безлім на вечір)
  await prisma.accommodationService.create({
    data: {
      accommodationId: house1.id,
      serviceId: chan1Service.id,
      specialPrice: 2000,
      isFreeWithStay: false,
      isExclusiveToGuests: false,
      isUnlimitedTime: true,
      usageRules: DEFAULT_USAGE_RULES,
      defaultReadyTime: '18:00',
    },
  });

  await prisma.accommodationService.create({
    data: {
      accommodationId: house2.id,
      serviceId: chan2Service.id,
      specialPrice: 2000,
      isFreeWithStay: false,
      isExclusiveToGuests: false,
      isUnlimitedTime: true,
      usageRules: DEFAULT_USAGE_RULES,
      defaultReadyTime: '18:00',
    },
  });

  await prisma.accommodationService.create({
    data: {
      accommodationId: house2.id,
      serviceId: jacuzzi2Service.id,
      specialPrice: 3000,
      isFreeWithStay: false,
      isExclusiveToGuests: false,
      isUnlimitedTime: true,
      usageRules: DEFAULT_USAGE_RULES,
      defaultReadyTime: '18:00',
    },
  });
  console.log('🔗 Прив’язано пакетні послуги (безлім на вечір) до Будинку №1 та Будинку №2.');
  console.log('🎉 Сід локації SHALASH успішно завершено (без тестових замовлень)!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

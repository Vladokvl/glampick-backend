# Майстер-план розробки бекенду GlamPick на Nest.js

> **Мета документа**: Покроковий, структурований інженерний план для побудови надійного production-ready SaaS бекенду для онлайн-бронювання глемпінгів та погодинних послуг на базі фреймворку **NestJS**, **Prisma ORM**, **PostgreSQL** та **TypeScript**.
>
> Цей план спроєктовано як навчальний гайд: кожен крок детально розкриває ключові концепції NestJS (Modules, Dependency Injection, Controllers, Providers, DTO, Pipes, Guards, Interceptors, Filters, Transactions, Scheduling, WebSockets, Swagger), логіку ціноутворення, розрахунку доступності, живого блокування слотів та запобігання конфліктам ресурсів.

---

## 📑 Зміст

1. [Архітектурна концепція: Простота, Шаблони та Фізичні ресурси](#1-архітектурна-концепція)
2. [Оптимізована та готова до копіювання Prisma-схема](#2-оптимізована-prisma-схема)
3. [Структура папок та модулів NestJS проєкту](#3-структура-папок-та-модулів-nestjs)
4. [Покроковий план реалізації (Roadmap)](#4-покроковий-план-реалізації-roadmap)
   - [Фаза 0: Ініціалізація проєкту, Config та Prisma](#фаза-0-ініціалізація-проєкту-config-та-prisma)
   - [Фаза 1: Common / Core інфраструктура (Pipes, Filters, Interceptors)](#фаза-1-common--core-інфраструктура)
   - [Фаза 2: Аутентифікація, Користувачі та SaaS-ліміти](#фаза-2-аутентифікація-користувачі-та-saas-ліміти)
   - [Фаза 3: B2B Адмін-модулі управління ресурсами](#фаза-3-b2b-адмін-модулі-управління-ресурсами)
   - [Фаза 4: Двигун тарифних планів та ціноутворення (Pricing Engine)](#фаза-4-двигун-тарифних-планів-та-ціноутворення-pricing-engine)
   - [Фаза 5: Двигун розрахунку доступності та календарів (Availability Engine)](#фаза-5-двигун-розрахунку-доступності-та-календарів-availability-engine)
   - [Фаза 6: Завантаження медіа (Cloudinary Uploads)](#фаза-6-завантаження-медіа-cloudinary-uploads)
   - [Фаза 7: WebSockets & Живе блокування слотів (Real-Time Availability)](#фаза-7-websockets--живе-блокування-слотів-real-time-availability)
   - [Фаза 8: Кошик та Гнучкий Чекаут (Guest Checkout: Ручне підтвердження або Онлайн-оплата)](#фаза-8-кошик-та-гнучкий-чекаут)
   - [Фаза 9: Модуль оплат, Вебхуки та Життєвий цикл замовлення](#фаза-9-модуль-оплат-вебхуки-та-життєвий-цикл-замовлення)
   - [Фаза 10: Фонові процеси та Cron (TTL очистка слотів)](#фаза-10-фонові-процеси-та-cron-ttl-очистка-слотів)
   - [Фаза 11: Модуль сповіщень (Resend Email)](#фаза-11-модуль-сповіщень-resend-email)
   - [Фаза 12: Публічний каталог та клієнтське API](#фаза-12-публічний-каталог-та-клієнтське-api)
   - [Фаза 13: Тестування (Unit + E2E), Swagger та Docker](#фаза-13-тестування-unit--e2e-swagger-та-docker)
5. [Критичні нюанси та вирішення підводних каменів](#5-критичні-нюанси-та-вирішення-підводних-каменів)

---

## 1. Архітектурна концепція

Система будується навколо **двох фундаментальних типів ресурсів** та **ключових інженерних оптимізацій**:

1. **Добове житло (`Accommodation`)**: куполи, A-frame котеджі, будиночки. Одиниця виміру — доба (ніч) із фіксованим check-in (14:00), check-out (11:00) та буфером прибирання (наприклад, 180 хв).
2. **Погодинні послуги (`Service`)**: чани, електро-джакузі, бані, масажі, мангальні зони. Одиниця виміру — сеанс (наприклад, 120 хв) або погодинно, з буферами до (натопити) та після (помити).
3. **Шаблони тарифів (`PricingTemplate`)**: дозволяють власнику налаштувати ціни один раз для 5–7 однакових куполів. Зміна ціни в шаблоні автоматично оновлює всі пов'язані об'єкти.
4. **Спільні фізичні ресурси (`SharedAsset`)**: елегантно вирішує взаємовиключні послуги на одному обладнанні (наприклад, чан на дровах vs електро-джакузі в одній чаші на терасі).
5. **Гнучкий чекаут (Guest Booking)**: гість бронює швидко без обов'язкової реєстрації. Хост може обрати: ручне підтвердження (хост сам зв'язується з клієнтом) або миттєва онлайн-оплата (100% або завдаток, наприклад, 30%).
6. **Живий статус доступності (WebSockets)**: коли клієнт заповнює форму та переходить до оплати, через WebSockets слот тимчасово блокується на 15 хвилин для всіх інших користувачів у реальному часі.

---

## 2. Оптимізована Prisma-схема

Схема позбавлена небезпечних JSON-полів у бізнес-правилах та містить складені індекси для високошвидкісного пошуку за датами:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
  moduleFormat = "cjs"
}

// ─── Enums ───────────────────────────────────────────────

enum Role {
  HOST
  SUPER_ADMIN
  GUEST
}

enum SubscriptionTier {
  FREE
  STANDARD
  EXTENDED
}

enum ServiceCategory {
  HOT_TUB  // Чан
  SAUNA    // Лазня / Сауна
  MASSAGE  // Масаж / СПА
  HOOKAH   // Кальян
  BBQ      // Альтанка / Мангал
  OTHER
}

enum OrderStatus {
  CART
  PENDING_PAYMENT      // Очікує оплати (діє TTL 15 хв)
  PENDING_CONFIRMATION  // Очікує ручного підтвердження хостом
  CONFIRMED            // Підтверджено (оплачено або схвалено хостом)
  CANCELLED            // Скасовано / час оплати вийшов
  COMPLETED            // Успішно завершено
}

enum PaymentStatus {
  UNPAID
  DEPOSIT_PAID         // Сплачено завдаток
  PAID                 // Сплачено 100%
  REFUNDED
  FAILED
}

enum BookingType {
  ONLINE_PAYMENT        // З обов'язковою онлайн-оплатою
  MANUAL_CONFIRMATION   // Без онлайн-оплати (хост зв'язується особисто)
}

enum PaymentType {
  FULL                  // 100% суми
  DEPOSIT               // Завдаток (наприклад, 30%)
  ON_ARRIVAL            // Розрахунок на місці
}

enum DiscountType {
  LENGTH_OF_STAY        // Від N ночей (напр. від 3 ночей -10%)
  EARLY_BIRD            // Раннє бронювання (напр. за 30 днів -15%)
  LAST_MINUTE           // Гарячі дати (напр. за 2 дні -20%)
}

// ─── Користувачі (Хости та Адміни) ────────────────────────

model User {
  id                    String           @id @default(uuid())
  email                 String           @unique
  passwordHash          String
  name                  String?
  phone                 String?
  role                  Role             @default(HOST)
  subscriptionTier      SubscriptionTier @default(FREE)
  subscriptionExpiresAt DateTime?
  createdAt             DateTime         @default(now())
  updatedAt             DateTime         @updatedAt

  locations Location[]
  orders    Order[]

  @@index([role])
}

// ─── Локація (Комплекс відпочинку) ────────────────────────

model Location {
  id               String   @id @default(uuid())
  ownerId          String
  owner            User     @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  name             String
  description      String?
  address          String?
  city             String?
  phone            String?
  images           String[] @default([])
  isPublished      Boolean  @default(true)
  
  timezone         String   @default("Europe/Kyiv")
  currency         String   @default("UAH")
  workStartHour    Int      @default(8)
  workEndHour      Int      @default(22)
  maxDaysInAdvance Int      @default(180)

  // Налаштування правил бронювання локації
  allowManualBooking   Boolean  @default(true) // Дозволити бронювання без онлайн-оплати
  allowDeposit         Boolean  @default(false) // Дозволити частковий завдаток
  depositPercent       Int?     @default(30)   // Розмір завдатку у %
  paymentMerchantToken String?                 // Токен еквайрингу хоста

  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  accommodations   Accommodation[]
  services         Service[]
  pricingTemplates PricingTemplate[]
  sharedAssets     SharedAsset[]
  discounts        DiscountRule[]
  blackouts        BlackoutDate[]
  orders           Order[]

  @@index([ownerId])
  @@index([isPublished])
}

// ─── Спільні фізичні ресурси (Чан/Джакузі 2-в-1, Тераса) ──

model SharedAsset {
  id          String   @id @default(uuid())
  locationId  String
  location    Location @relation(fields: [locationId], references: [id], onDelete: Cascade)
  name        String   // "Гідромасажна чаша на терасі №1"

  accommodations Accommodation[]
  services       Service[]
  orderItems     OrderItem[]

  @@index([locationId])
}

// ─── Шаблони тарифів (Rate Plans для 5-7 однакових куполів) ─

model PricingTemplate {
  id             String   @id @default(uuid())
  locationId     String
  location       Location @relation(fields: [locationId], references: [id], onDelete: Cascade)
  name           String   // Напр. "Тариф: Стандартний Купол"

  pricePerNight  Decimal  @db.Decimal(10, 2)
  weekendPrice   Decimal? @db.Decimal(10, 2)
  
  capacityIncluded Int    @default(2)
  extraGuestFee    Decimal @db.Decimal(10, 2) @default(0)

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  accommodations Accommodation[]
  services       Service[]
  seasons        SeasonalRate[]

  @@index([locationId])
}

// ─── 1. Добове житло (Куполи / Котеджі / Номери) ─────────

model Accommodation {
  id                 String   @id @default(uuid())
  locationId         String
  location           Location @relation(fields: [locationId], references: [id], onDelete: Cascade)

  name               String   // "Купольний будиночок №1"
  description        String?
  images             String[] @default([])
  area               Int?
  bedrooms           Int?     @default(1)

  // Зв'язок із загальним шаблоном тарифу
  pricingTemplateId  String?
  pricingTemplate    PricingTemplate? @relation(fields: [pricingTemplateId], references: [id], onDelete: SetNull)

  // Індивідуальні ціни (якщо pricingTemplateId == null)
  pricePerNight      Decimal? @db.Decimal(10, 2)
  weekendPrice       Decimal? @db.Decimal(10, 2)
  capacityIncluded   Int      @default(2)
  capacityMax        Int      @default(4)
  extraGuestFee      Decimal  @db.Decimal(10, 2) @default(0)

  // Спільне обладнання
  sharedAssetId      String?
  sharedAsset        SharedAsset? @relation(fields: [sharedAssetId], references: [id], onDelete: SetNull)

  // Таймінги
  checkInTime        String   @default("14:00")
  checkOutTime       String   @default("11:00")
  cleaningBufferMin  Int      @default(180) // Прибирання після виїзду
  minNights          Int      @default(1)
  minNoticeHours     Int      @default(0)
  
  isActive           Boolean  @default(true)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  seasons            SeasonalRate[]
  services           AccommodationService[]
  blackouts          BlackoutDate[]
  orderItems         OrderItem[]

  @@index([locationId, isActive])
  @@index([pricingTemplateId])
  @@index([sharedAssetId])
}

// ─── 2. Погодинні послуги (Чан, Джакузі, Баня, Мангал) ────

model Service {
  id                 String          @id @default(uuid())
  locationId         String
  location           Location        @relation(fields: [locationId], references: [id], onDelete: Cascade)

  category           ServiceCategory @default(HOT_TUB)
  name               String          // "Чан на дровах", "Електро-джакузі"
  description        String?
  images             String[]        @default([])

  pricingTemplateId  String?
  pricingTemplate    PricingTemplate? @relation(fields: [pricingTemplateId], references: [id], onDelete: SetNull)

  basePrice          Decimal         @db.Decimal(10, 2)
  durationMinutes    Int             @default(120)
  pricePerExtraHour  Decimal?        @db.Decimal(10, 2)
  capacityMax        Int             @default(6)

  // Спільне обладнання: однаковий sharedAssetId блокує сусідні послуги
  sharedAssetId      String?
  sharedAsset        SharedAsset?    @relation(fields: [sharedAssetId], references: [id], onDelete: SetNull)

  bufferBeforeMin    Int             @default(30) // Натопити
  bufferAfterMin     Int             @default(30) // Помити/злити воду
  minNoticeHours     Int             @default(2)

  isStandalone       Boolean         @default(true)
  isActive           Boolean         @default(true)
  createdAt          DateTime        @default(now())
  updatedAt          DateTime        @updatedAt

  options            ServiceOption[]
  accommodations     AccommodationService[]
  seasons            SeasonalRate[]
  blackouts          BlackoutDate[]
  orderItems         OrderItem[]

  @@index([locationId, isActive])
  @@index([sharedAssetId])
  @@index([pricingTemplateId])
}

// ─── Додаткові опції послуги ─────────────────────────────

model ServiceOption {
  id          String   @id @default(uuid())
  serviceId   String
  service     Service  @relation(fields: [serviceId], references: [id], onDelete: Cascade)

  name        String   // "Дубовий віник", "Аромамасла"
  price       Decimal  @db.Decimal(10, 2)
  isRequired  Boolean  @default(false)
  isActive    Boolean  @default(true)

  orderItemOptions OrderItemOption[]

  @@index([serviceId])
}

// ─── 3. Зв'язок «Житло ↔ Послуга» (Add-ons та знижки) ──────

model AccommodationService {
  id                  String        @id @default(uuid())
  accommodationId     String
  accommodation       Accommodation @relation(fields: [accommodationId], references: [id], onDelete: Cascade)
  serviceId           String
  service             Service       @relation(fields: [serviceId], references: [id], onDelete: Cascade)

  specialPrice        Decimal?      @db.Decimal(10, 2) // Знижена ціна для мешканців
  isFreeWithStay      Boolean       @default(false)     // Безкоштовно для мешканців
  isExclusiveToGuests Boolean       @default(false)     // Тільки для мешканців котеджу

  createdAt           DateTime      @default(now())

  @@unique([accommodationId, serviceId])
  @@index([accommodationId])
  @@index([serviceId])
}

// ─── 4. Сезони та Святкові періоди ───────────────────────

model SeasonalRate {
  id                String           @id @default(uuid())
  name              String           // "Новий Рік 2026", "Літній сезон"
  
  templateId        String?
  template          PricingTemplate? @relation(fields: [templateId], references: [id], onDelete: Cascade)
  accommodationId   String?
  accommodation     Accommodation?   @relation(fields: [accommodationId], references: [id], onDelete: Cascade)
  serviceId         String?
  service           Service?         @relation(fields: [serviceId], references: [id], onDelete: Cascade)

  startDate         DateTime
  endDate           DateTime

  pricePerNight     Decimal          @db.Decimal(10, 2)
  weekendPrice      Decimal?         @db.Decimal(10, 2)
  minStayNights     Int?             @default(1)

  createdAt         DateTime         @default(now())

  @@index([templateId, startDate, endDate])
  @@index([accommodationId, startDate, endDate])
  @@index([serviceId, startDate, endDate])
}

// ─── 5. Знижки (LOS, Early Bird, Last Minute) ────────────

model DiscountRule {
  id              String       @id @default(uuid())
  locationId      String
  location        Location     @relation(fields: [locationId], references: [id], onDelete: Cascade)

  name            String       // "Знижка від 3 ночей (-10%)"
  type            DiscountType
  discountPercent Float
  thresholdValue  Int          // кількість днів або ночей
  isActive        Boolean      @default(true)

  @@index([locationId, isActive])
}

// ─── 6. Закриття дат на ремонт ───────────────────────────

model BlackoutDate {
  id              String         @id @default(uuid())
  locationId      String
  location        Location       @relation(fields: [locationId], references: [id], onDelete: Cascade)

  accommodationId String?
  accommodation   Accommodation? @relation(fields: [accommodationId], references: [id], onDelete: Cascade)
  serviceId       String?
  service         Service?       @relation(fields: [serviceId], references: [id], onDelete: Cascade)

  reason          String
  startDate       DateTime
  endDate         DateTime

  @@index([locationId, startDate, endDate])
  @@index([accommodationId, startDate, endDate])
  @@index([serviceId, startDate, endDate])
}

// ─── 7. Замовлення та Елементи кошика ────────────────────

model Order {
  id               String        @id @default(uuid())
  locationId       String
  location         Location      @relation(fields: [locationId], references: [id], onDelete: Cascade)
  userId           String?
  user             User?         @relation(fields: [userId], references: [id], onDelete: SetNull)

  status           OrderStatus   @default(CART)
  paymentStatus    PaymentStatus @default(UNPAID)
  bookingType      BookingType   @default(ONLINE_PAYMENT)
  paymentType      PaymentType   @default(FULL)
  paymentProvider  String?
  cartToken        String?

  guestName        String?
  guestEmail       String?
  guestPhone       String?
  notes            String?

  totalPrice       Decimal       @db.Decimal(10, 2) @default(0)
  depositAmount    Decimal?      @db.Decimal(10, 2) // Сума завдатку
  currency         String        @default("UAH")
  
  expiresAt        DateTime?     // TTL для блокування слотів (15 хв на оплату)
  createdAt        DateTime      @default(now())
  updatedAt        DateTime      @updatedAt

  items            OrderItem[]

  @@index([locationId, status])
  @@index([cartToken])
  @@index([status, expiresAt])
}

model OrderItem {
  id              String        @id @default(uuid())
  orderId         String
  order           Order         @relation(fields: [orderId], references: [id], onDelete: Cascade)

  accommodationId String?
  accommodation   Accommodation? @relation(fields: [accommodationId], references: [id], onDelete: SetNull)
  serviceId       String?
  service         Service?       @relation(fields: [serviceId], references: [id], onDelete: SetNull)
  
  // ID фізичного ресурсу для швидкої перевірки конфліктів обладнання
  sharedAssetId   String?
  sharedAsset     SharedAsset?   @relation(fields: [sharedAssetId], references: [id], onDelete: SetNull)

  parentItemId    String?
  parentItem      OrderItem?     @relation("OrderItemChildren", fields: [parentItemId], references: [id], onDelete: Cascade)
  childItems      OrderItem[]    @relation("OrderItemChildren")

  price           Decimal       @db.Decimal(10, 2)
  guestCount      Int           @default(1)

  startTime       DateTime
  endTime         DateTime

  blockStartTime  DateTime
  blockEndTime    DateTime

  selectedOptions OrderItemOption[]

  @@index([orderId])
  @@index([accommodationId, blockStartTime, blockEndTime])
  @@index([serviceId, blockStartTime, blockEndTime])
  @@index([sharedAssetId, blockStartTime, blockEndTime])
}

model OrderItemOption {
  id              String        @id @default(uuid())
  orderItemId     String
  orderItem       OrderItem     @relation(fields: [orderItemId], references: [id], onDelete: Cascade)

  serviceOptionId String
  serviceOption   ServiceOption @relation(fields: [serviceOptionId], references: [id], onDelete: Cascade)

  price           Decimal       @db.Decimal(10, 2)

  @@index([orderItemId])
}
```

---

## 3. Структура папок та модулів NestJS

```
src/
├── app.module.ts                   # Кореневий модуль застосунку
├── main.ts                         # Точка входу: глобальні Pipes, Filters, Swagger, CORS
├── common/                         # Спільна інфраструктура
│   ├── decorators/                 # @CurrentUser(), @Roles(), @Public()
│   ├── dto/                        # PaginationDto, IdParamDto, DateRangeDto
│   ├── filters/                    # AllExceptionsFilter, PrismaExceptionFilter
│   ├── guards/                     # JwtAuthGuard, RolesGuard, SubscriptionTierGuard
│   ├── interceptors/               # TransformResponseInterceptor, LoggingInterceptor
│   └── utils/                      # Timezone helpers (date-fns-tz), Date overlaps
├── config/                         # Конфігурація середовища (ConfigModule)
│   ├── app.config.ts
│   ├── database.config.ts
│   ├── cloudinary.config.ts
│   └── resend.config.ts
├── lib/
│   └── prisma.ts                   # Централізований екземпляр PrismaClient
└── modules/                        # Бізнес-модулі
    ├── auth/                       # Реєстрація, JWT/сесії, хешування bcrypt
    ├── users/                      # Профіль користувача (тільки SUPER_ADMIN)
    ├── admin/                      # B2B Функціонал для ролі HOST
    │   ├── locations/              # Локації та перевірка тарифних лімітів
    │   ├── shared-assets/          # Спільне обладнання (чани/джакузі на одній терасі)
    │   ├── pricing-templates/      # Шаблони тарифів (для 5-7 однакових куполів)
    │   ├── accommodations/         # Будиночки / котеджі / номери
    │   ├── services/               # Погодинні послуги та опції
    │   ├── seasonal-rates/         # Сезонні та святкові тарифи
    │   ├── discount-rules/         # Знижки (LOS, Early Bird, Last Minute)
    │   ├── blackout-dates/         # Закриття дат на ремонт
    │   └── orders/                 # Керування бронюваннями (підтвердження, скасування)
    ├── uploads/                    # Завантаження та стиснення фото (Cloudinary)
    ├── events/                     # WebSockets (AvailabilityGateway: живий статус слотів)
    ├── pricing/                    # Двигун розрахунку цін (чистий домен)
    ├── availability/               # Двигун перевірки доступності та календарів
    ├── cart/                       # Кошик та розрахунок вартості
    ├── orders/                     # Оформлення замовлення (ACID чекаут + Guest Booking)
    ├── payments/                   # Обробка оплат (Monobank/LiqPay/Mock) + Webhooks
    ├── notifications/              # Транзакційні листи (Resend Email)
    ├── catalog/                    # Публічний каталог локацій для сайту/віджету
    └── tasks/                      # @nestjs/schedule (Cron очистка слотів по TTL 15 хв)
```

---

## 4. Покроковий план реалізації (Roadmap)

### Фаза 0: Ініціалізація проєкту, Config та Prisma

#### Залежності:
```bash
npm i @nestjs/config @nestjs/swagger swagger-ui-express
npm i class-validator class-transformer
npm i @prisma/client @prisma/adapter-pg pg
npm i -D prisma @types/pg
npm i bcryptjs cookie-parser date-fns date-fns-tz
npm i -D @types/bcryptjs @types/cookie-parser
# Медіа, сокети та пошта:
npm i cloudinary multer resend
npm i -D @types/multer
npm i @nestjs/websockets @nestjs/platform-socket.io socket.io
npm i @nestjs/schedule
```

#### Кроки:
1. Оновити схему `prisma/schema.prisma` під фінальну структуру.
2. Запустити міграцію `npx prisma migrate dev --name sync_schema_v2` та згенерувати клієнт `npx prisma generate`.

---

### Фаза 1: Common / Core інфраструктура
- Глобальний `ValidationPipe` у `main.ts` (`whitelist: true`, `transform: true`).
- Централізований `AllExceptionsFilter` з перехопленням кодів помилок Prisma (`P2002`, `P2025`).
- `TransformResponseInterceptor` для уніфікації `{ success: true, data: ... }`.
- Swagger документація `/api/docs`.

---

### Фаза 2: Аутентифікація, Користувачі та Ролі
- `AuthModule`: реєстрація хостів `POST /auth/register`, логін `POST /auth/login`, захист Bearer JWT.
- `UsersModule`: керування акаунтами, захищено `SUPER_ADMIN`.
- `RolesGuard` + `@Roles(...)` + `@CurrentUser()`.

---

### Фаза 3: B2B Адмін-модулі управління ресурсами
1. **`LocationsModule`**: налаштування комплексу, робочі години, таймзона, прапорці `allowManualBooking`, `allowDeposit`, `depositPercent`.
2. **`SharedAssetsModule`**: спільне фізичне обладнання (чаша чану/джакузі на терасі).
3. **`PricingTemplatesModule`**: шаблони тарифів для однакових будиночків.
4. **`AccommodationsModule`**: CRUD куполів/котеджів (прив'язка до шаблону цін, буфер прибирання `cleaningBufferMin`, місткість).
5. **`ServicesModule` & `ServiceOptionsModule`**: послуги з буферами до/після та платними опціями.
6. **`AccommodationServicesModule`**: зв'язок житло-послуга (спецціна, безкоштовно з котеджем, ексклюзивність).
7. **`SeasonalRatesModule`, `DiscountRulesModule`, `BlackoutDatesModule`**: сезони, автоматичні знижки, закриття дат на ремонт.
8. **`AdminOrdersModule`**: перегляд списку бронювань хостом, кнопки "Підтвердити" (для ручного підтвердження) та "Скасувати", а також можливість для хоста вручну додати послугу (чан/джакузі на місці) до існуючого замовлення гостя або зафіксувати це вручну.

---

### Фаза 4: Двигун тарифних планів та ціноутворення (Pricing Engine)
Ізольований сервіс `PricingEngineService`:
1. Отримує об'єкт, діапазон дат та кількість гостей.
2. Визначає діючий тариф (Шаблон або власні ціни об'єкта).
3. Для кожної доби/слоту:
   - Враховує вихідні дні (Пт, Сб).
   - Шукає активний `SeasonalRate` (свята/сезони).
   - Додає доплату за гостей понад `capacityIncluded`.
   - Застосовує знижки `DiscountRule` (LOS, Early Bird).
4. Якщо увімкнено завдаток (`allowDeposit: true`), вираховує `depositAmount = totalPrice * (depositPercent / 100)`.
5. Повертає прозорий breakdown вартості та фінальну суму.

---

### Фаза 5: Двигун розрахунку доступності та календарів (Availability Engine)
1. **Timezone helpers (`date-fns-tz`)**: локальний час `Europe/Kyiv` -> збереження в UTC.
2. **`AccommodationAvailabilityEngine`**:
   - Розрахунок доступних ночей (з урахуванням замовлень, буфера прибирання, ремонту та `SharedAsset`).
3. **`ServiceAvailabilityEngine`**:
   - Генерація слотів у межах робочих годин з урахуванням буферів `bufferBeforeMin`/`bufferAfterMin`, завчасного попередження `minNoticeHours`, конфліктів обладнання `SharedAsset` та ексклюзивності.
4. Публічний ендпоінт: `GET /public/availability/search`.

---

### Фаза 6: Завантаження медіа (Cloudinary Uploads)
Створюємо модуль `UploadsModule`:
1. `CloudinaryService`: налаштування API credentials, завантаження зображення через потік (stream).
2. Автоматична оптимізація: конвертація у WebP, зменшення роздільної здатності до оптимальних для мобільних пристроїв розмірів.
3. Ендпоінт: `POST /admin/uploads/image` з використанням `FileInterceptor('file')`.

---

### Фаза 7: WebSockets & Живе блокування слотів (Real-Time Availability)
Створюємо модуль `EventsModule` із шлюзом `AvailabilityGateway`:
1. Клієнт на сторінці бронювання підключається до кімнати локації: `joinLocation(locationId)`.
2. Коли клієнт натискає "Перейти до оплати", сервер надсилає подію `slot:hold`:
   - Усі інші відкриті вкладки отримують сигнал про тимчасову зайнятість слоту.
3. Якщо час оплати вичерпано (15 хв) або оплату скасовано, сервер надсилає `slot:release`.

---

### Фаза 8: Кошик та Гнучкий Чекаут
Створюємо модулі `CartModule` та `OrdersModule`:
1. **Кошик (`CartService`)**: зберігання вибраних послуг/житла за `cartToken`, валідація сумісності.
2. **Оформлення (`CheckoutService`)**:
   - **Guest Booking**: гість не зобов'язаний реєструватись (вводить ім'я, телефон, email).
   - Генерація захищеного токена скасування `cancellationSecretToken`.
   - Транзакція `prisma.$transaction`:
     - **Сценарій 1 (Ручне підтвердження)**: статус `PENDING_CONFIRMATION` -> надсилання листа гостю та сповіщення хосту -> очікування дзвінка або кліку хоста.
     - **Сценарій 2 (Онлайн-оплата)**: статус `PENDING_PAYMENT` + `expiresAt = now + 15 хв` -> трансляція `slot:hold` через WebSocket -> генерація лінка на оплату повної вартості або завдатку.
3. **Ендпоінт самостійного скасування гостем (`POST /public/orders/cancel`)**:
   - Авторизація за `cancellationSecretToken`.
   - Перевірка правил політики скасування локації (`cancellationDeadlineDays`, утримання завдатку або ступенева шкала).
   - Переведення замовлення у статус `CANCELLED`, вивільнення слотів у календарі та надсилання подій через WebSocket.

---

### Фаза 9: Модуль оплат, Вебхуки та Життєвий цикл замовлення
Створюємо модуль `PaymentsModule`:
1. `PaymentGateway` інтерфейс (`MockPaymentGateway`, `MonobankPaymentGateway`):
   - Створення сесії оплати.
   - Метод повернення коштів (`refundPayment(orderId, amount)`) згідно з політикою скасування.
2. Вебхук `POST /payments/webhook/:provider`:
   - Валідація криптографічного підпису.
   - Успіх: переведення в `CONFIRMED` та `PAID` (або `DEPOSIT_PAID`).
   - Відхилення: переведення в `FAILED`, звільнення слотів.

---

### Фаза 10: Фонові процеси та Cron (TTL очистка слотів)
1. Підключення `ScheduleModule.forRoot()`.
2. `OrderCleanupTask`:
   - Що 1 хвилину шукає замовлення зі статусом `PENDING_PAYMENT` та `expiresAt < now()`.
   - Переводить їх у `CANCELLED`.
   - Емітить `slot:release` через WebSocket.

---

### Фаза 11: Модуль сповіщень (Resend Email)
Створюємо модуль `NotificationsModule`:
1. Інтеграція з SDK `resend`.
2. Шаблони листів:
   - Підтвердження бронювання з електронним ваучером, деталями заїзду та персональним посиланням на скасування броні (`cancelToken`).
   - Сповіщення для хоста про нове бронювання.
   - Сповіщення про скасування гостем або хостом (з розрахунком повернутих коштів).

---

### Фаза 12: Публічний каталог та клієнтське API
1. `GET /public/locations/:id` — картка локації з фото з Cloudinary.
2. `GET /public/locations/:id/catalog` — список усіх об'єктів та послуг.
3. `GET /public/orders/:id` — сторінка замовлення гостя.
4. Кешування частих запитів через `@nestjs/cache-manager`.

---

### Фаза 13: Тестування (Unit + E2E), Swagger та Docker
1. Unit-тести для `PricingEngineService` та `AvailabilityEngine`.
2. E2E тести (ручне підтвердження, онлайн-оплата, таймаут слотів, скасування замовлення за посиланням).
3. Dockerfile для production-збірки.

---

## 5. Критичні нюанси та вирішення підводних каменів

| Нюанс | Чому виникає | Як вирішено в цьому плані |
|---|---|---|
| **Конфлікт обладнання (Чан/Джакузі)** | Кілька послуг ділять одну фізичну чашу на терасі | Патерн `SharedAsset`: обидві послуги мають однаковий `sharedAssetId`. Зайнятість однієї автоматично блокує іншу |
| **Редагування 5-7 однакових куполів** | Власнику незручно міняти ціни окремо в кожному котеджі | Патерн `PricingTemplate` (Тарифний план): зміна ціни в одному шаблоні оновлює всі 7 куполів |
| **Гонка бронювань (Race Condition)** | Одночасне натискання "Забронювати" двома гостями | Подвійний захист: **WebSockets** (блокує слот на UI) + **ACID транзакція `prisma.$transaction`** на рівні БД |
| **Завислі слоти при закритті вікна оплати** | Гість передумав оплачувати | Поле `expiresAt` (TTL 15 хв) + щохвилинний Cron скасовує замовлення та надсилає `slot:release` |
| **Бар'єр реєстрації для гостя** | Гість кидає кошик, якщо треба створювати акаунт | **Guest Checkout**: бронювання за 30 секунд без паролів (ім'я, телефон, email записуються в замовлення) |
| **Гнучкість оплати (завдаток vs 100%)** | Не всі гості готові одразу платити всю суму | Підтримка налаштування завдатку `allowDeposit` (наприклад, 30%) + режим без оплати з ручним узгодженням |
| **Скасування гостем та повернення коштів** | Гість не може приїхати і хоче скасувати без дзвінка | Self-service посилання в email (`cancellationSecretToken`) + гнучкі правила повернення (дедлайн, завдаток або східчаста шкала) |
| **Важкі фотографії сповільнюють сайт** | Хости завантажують фото з iPhone по 10-15 МБ | Модуль **Cloudinary**: автоконвертація у WebP, зменшення ваги файлу до 90% без втрати якості |
| **Плутанина з часовими поясами (DST)** | Сервер у UTC, а глемпінг у `Europe/Kyiv` | Усі дати в базі зберігаються в UTC, а генерація слотів виконується через `date-fns-tz` за таймзоною комплексу |
| **Float-помилки в грошах** | Розрахунок `Number()` у JS може давати `2999.999999` | Prisma тип `Decimal(10,2)` + фіксоване округлення до 2 знаків |

---

## 6. Стратегічні напрямки розвитку на майбутнє

1. **No-Code конструктор сайтів з вбудованим Booking Engine**:
   - Готові дизайн-шаблони для куполів, глемпінгів, котеджних містечок та SPA.
   - Нативна інтеграція календаря доступності та чекауту в сторінки сайту.
   - Підключення кастомних доменів.
2. **AI Co-Pilot в адмін-панелі хоста**:
   - Аналіз бізнес-показників (ADR, Occupancy, дохідність послуг).
   - Створення та конфігурація сутностей через природну мову.
   - AI-помічник для правил блокування та колізій `SharedAsset`.
3. **Telegram-бот для хоста та сервісного персоналу**:
   - Миттєві пуші з inline-кнопками «Підтвердити» / «Скасувати».
   - Ранковий чек-лист прибирань для покоївок та графік підготовки чанів/бань для операторів.

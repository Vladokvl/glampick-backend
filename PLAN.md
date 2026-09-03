# Майстер-план розробки бекенду GlamPick на Nest.js

> **Мета документа**: Покроковий, структурований інженерний план для побудови надійного production-ready SaaS бекенду для онлайн-бронювання глемпінгів та погодинних послуг на базі фреймворку **NestJS**, **Prisma ORM**, **PostgreSQL** та **TypeScript**.
>
> Цей план спроєктовано як навчальний гайд: кожен крок детально розкриває ключові концепції NestJS (Modules, Dependency Injection, Controllers, Providers, DTO, Pipes, Guards, Interceptors, Filters, Transactions, Scheduling, Swagger), логіку ціноутворення, розрахунку доступності та запобігання конфліктам ресурсів.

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
   - [Фаза 6: Кошик та ACID-чекаут із захистом від Race Conditions](#фаза-6-кошик-та-acid-чекаут-із-захистом-від-race-conditions)
   - [Фаза 7: Модуль оплат, Вебхуки та Життєвий цикл замовлення](#фаза-7-модуль-оплат-вебхуки-та-життєвий-цикл-замовлення)
   - [Фаза 8: Фонові процеси та Cron (TTL очистка слотів)](#фаза-8-фонові-процеси-та-cron-ttl-очистка-слотів)
   - [Фаза 9: Публічний каталог та клієнтське API](#фаза-9-публічний-каталог-та-клієнтське-api)
   - [Фаза 10: Тестування (Unit + E2E), Swagger та Docker](#фаза-10-тестування-unit--e2e-swagger-та-docker)
5. [Критичні нюанси та вирішення підводних каменів](#5-критичні-нюанси-та-вирішення-підводних-каменів)

---

## 1. Архітектурна концепція

Система будується навколо **двох фундаментальних типів ресурсів** та **двох ключових оптимізацій**:

1. **Добове житло (`Accommodation`)**: куполи, A-frame котеджі, будиночки. Одиниця виміру — доба (ніч) із фіксованим check-in (14:00), check-out (11:00) та буфером прибирання (наприклад, 180 хв).
2. **Погодинні послуги (`Service`)**: чани, електро-джакузі, бані, масажі, мангальні зони. Одиниця виміру — сеанс (наприклад, 120 хв) або погодинно, з буферами до (натопити) та після (помити).
3. **Шаблони тарифів (`PricingTemplate`)**: дозволяють власнику налаштувати ціни один раз для 5–7 однакових куполів. Зміна ціни в шаблоні автоматично оновлює всі пов'язані об'єкти.
4. **Спільні фізичні ресурси (`SharedAsset`)**: елегантно вирішує взаємовиключні послуги на одному обладнанні (наприклад, чан на дровах vs електро-джакузі в одній чаші на терасі).

---

## 2. Оптимізована Prisma-схема

Схема позбавлена небезпечних JSON-полів у бізнес-правилах та містить усі необхідні складені індекси для високошвидкісного пошуку за датами:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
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
  PENDING
  CONFIRMED
  CANCELLED
  COMPLETED
}

enum PaymentStatus {
  UNPAID
  PENDING
  PAID
  REFUNDED
  FAILED
}

enum DiscountType {
  LENGTH_OF_STAY // Від N ночей (напр. від 3 ночей -10%)
  EARLY_BIRD     // Раннє бронювання (напр. за 30 днів -15%)
  LAST_MINUTE    // Гарячі дати (напр. за 2 дні -20%)
}

// ─── Користувачі ─────────────────────────────────────────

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

// ─── Локація (Комплекс) ───────────────────────────────────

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

// ─── Спільні фізичні ресурси (Чан/Джакузі на 1 чашу, Тераса) ───

model SharedAsset {
  id          String   @id @default(uuid())
  locationId  String
  location    Location @relation(fields: [locationId], references: [id], onDelete: Cascade)
  name        String   // Напр. "Гідромасажна чаша на терасі №1"

  accommodations Accommodation[]
  services       Service[]
  orderItems     OrderItem[]

  @@index([locationId])
}

// ─── Шаблони тарифів / Тарифні плани (для масового застосування) ───

model PricingTemplate {
  id             String   @id @default(uuid())
  locationId     String
  location       Location @relation(fields: [locationId], references: [id], onDelete: Cascade)
  name           String   // Напр. "Тариф: Стандартний Купол"

  // Базові тарифи шаблону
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

  // Зв'язок із загальним шаблоном тарифу (якщо один для 5-7 будиночків)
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

  // Зв'язок із шаблоном тарифу (опціонально)
  pricingTemplateId  String?
  pricingTemplate    PricingTemplate? @relation(fields: [pricingTemplateId], references: [id], onDelete: SetNull)

  // Базова ціна за сеанс
  basePrice          Decimal         @db.Decimal(10, 2)
  durationMinutes    Int             @default(120)
  pricePerExtraHour  Decimal?        @db.Decimal(10, 2)
  capacityMax        Int             @default(6)

  // Спільне обладнання: однаковий sharedAssetId блокує сусідні послуги
  sharedAssetId      String?
  sharedAsset        SharedAsset?    @relation(fields: [sharedAssetId], references: [id], onDelete: SetNull)

  // Буфери підготовки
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
  thresholdValue  Int          // значення днів або ночей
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
  paymentProvider  String?
  cartToken        String?

  guestName        String?
  guestEmail       String?
  guestPhone       String?
  notes            String?
  totalPrice       Decimal       @db.Decimal(10, 2) @default(0)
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
│   └── subscription.config.ts
├── database/                       # Prisma Module
│   ├── prisma.module.ts            # @Global() PrismaModule
│   └── prisma.service.ts           # Сервіс Prisma з hooks onModuleInit/onModuleDestroy
└── modules/                        # Бізнес-модулі
    ├── auth/                       # Реєстрація, JWT/сесії, хешування bcrypt
    ├── users/                      # Профіль користувача
    ├── admin/                      # B2B Функціонал для ролі HOST
    │   ├── locations/              # Локації та перевірка тарифних лімітів
    │   ├── shared-assets/          # Спільне обладнання (чани/джакузі на одній терасі)
    │   ├── pricing-templates/      # Шаблони тарифів (для 5-7 однакових куполів)
    │   ├── accommodations/         # Будиночки / котеджі / номери
    │   ├── services/               # Погодинні послуги та опції
    │   ├── seasonal-rates/         # Сезонні та святкові тарифи
    │   ├── discount-rules/         # Знижки (LOS, Early Bird, Last Minute)
    │   ├── blackout-dates/         # Закриття дат на ремонт
    │   └── bookings/               # Управління замовленнями власником
    ├── pricing/                    # Двигун розрахунку цін (чистий домен)
    │   ├── pricing.module.ts
    │   └── pricing-engine.service.ts
    ├── availability/               # Двигун перевірки доступності та календарів
    │   ├── availability.module.ts
    │   ├── availability.controller.ts
    │   ├── availability.service.ts
    │   └── engines/                # AccommodationAvailability, ServiceAvailability
    ├── cart/                       # Кошик та розрахунок вартості
    ├── orders/                     # Оформлення замовлення (ACID чекаут з concurrency-lock)
    ├── payments/                   # Обробка оплат (Stripe/LiqPay/Mock) + Webhooks
    ├── catalog/                    # Публічний каталог локацій для сайту/віджету
    └── tasks/                      # @nestjs/schedule (Cron очистка слотів по TTL)
```

---

## 4. Покроковий план реалізації (Roadmap)

### Фаза 0: Ініціалізація проєкту, Config та Prisma

#### Що вивчаємо в NestJS:
- Структура Nest CLI, створення модулів, файли конфігурацій `ConfigModule`, життєвий цикл сервісів (`OnModuleInit`, `OnModuleDestroy`).

#### Кроки:
1. **Створення проєкту**:
   ```bash
   npm i -g @nestjs/cli
   nest new glampick-backend --package-manager npm
   ```
2. **Встановлення необхідних залежностей**:
   ```bash
   npm i @nestjs/config @nestjs/swagger swagger-ui-express
   npm i class-validator class-transformer
   npm i @prisma/client @prisma/adapter-pg pg
   npm i -D prisma @types/pg
   npm i bcryptjs cookie-parser date-fns date-fns-tz
   npm i -D @types/bcryptjs @types/cookie-parser
   ```
3. **Налаштування `.env` та `ConfigModule`**:
   - Створити типізований конфіг середовища (`DATABASE_URL`, `JWT_SECRET`, `PORT`, `FRONTEND_URL`).
4. **Підключення Prisma**:
   - Скопіювати схему з Розділу 2 у `prisma/schema.prisma`.
   - Створити `DatabaseModule` та `PrismaService` з глобальним експортом `@Global()`.
   - Запустити початкову міграцію: `npx prisma migrate dev --name init_database`.

---

### Фаза 1: Common / Core інфраструктура

#### Що вивчаємо в NestJS:
- **Pipes** (трансформація та валідація DTO).
- **Exception Filters** (централізована обробка помилок та статус-кодів).
- **Interceptors** (уніфікація відповідей API, логування).
- **Swagger / OpenAPI** (автоматична генерація інтерактивної документації).

#### Кроки:
1. **Глобальний `ValidationPipe`** у `main.ts`:
   - Налаштувати `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
2. **Глобальний `AllExceptionsFilter`**:
   - Перехоплення стандартних помилок та помилок Prisma (код `P2002` -> `409 Conflict`, `P2025` -> `404 Not Found`).
   - Уніфікований JSON відповіді: `{ statusCode, message, error, timestamp, path }`.
3. **`TransformResponseInterceptor`**:
   - Автоматичне обгортання успішних результатів у `{ success: true, data: ... }`.
4. **Swagger документація**:
   - Налаштування `DocumentBuilder` за шляхом `/api/docs`.

---

### Фаза 2: Аутентифікація, Користувачі та SaaS-ліміти

#### Що вивчаємо в NestJS:
- **Guards** (`CanActivate`) для перевірки прав.
- **Custom Decorators** (`@CurrentUser()`, `@Roles()`).
- **Passport.js / JWT Strategy** або сесійні куки.

#### Кроки:
1. **`UsersModule`**:
   - Методи пошуку користувача, створення, безпечний селект без повернення `passwordHash`.
2. **`AuthModule`**:
   - Ендпоінти: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`.
   - Хешування через `bcryptjs`.
   - Генерація JWT токенів або безпечних httpOnly cookies.
3. **`JwtAuthGuard` та `RolesGuard`**:
   - Захист адміністративних маршрутів для ролей `HOST` та `SUPER_ADMIN`.
4. **SaaS-ліміти (`subscription.config.ts`)**:
   - Створення конфігурації квот тарифів (`FREE`, `STANDARD`, `EXTENDED`).
   - Додавання перевірки лімітів при створенні нових ресурсів.

---

### Фаза 3: B2B Адмін-модулі управління ресурсами

#### Що вивчаємо в NestJS:
- CRUD контролери, валідація DTO за допомогою `class-validator` (`@IsString()`, `@IsNumber()`, `@IsOptional()`, `@Min()`).
- Впровадження залежностей (Dependency Injection) між сервісами.

#### Кроки:
1. **`LocationsModule`**:
   - Створення та налаштування локації комплексу (назва, адреса, часовий пояс `timezone`, робочі години).
   - Перевірка власності об'єкта (`ownerId === currentUser.id`).
2. **`SharedAssetsModule`**:
   - Управління спільним фізичним обладнанням (наприклад: *"Чаша на терасі Купола №1"*).
3. **`PricingTemplatesModule`**:
   - Створення шаблонів тарифів для 5–7 однакових куполів (ціна за будень, вихідний, доплата за гостя).
4. **`AccommodationsModule`**:
   - Управління купольними будинками/котеджами.
   - Можливість обрати `pricingTemplateId` або задати індивідуальні ціни.
   - Прив'язка до `sharedAssetId` за потреби.
5. **`ServicesModule` & `ServiceOptionsModule`**:
   - Управління послугами (чани, бані, джакузі, масажі) та додатковими опціями (віники, масла).
   - Налаштування `durationMinutes`, буферів `bufferBeforeMin`/`bufferAfterMin`, прив'язка до `sharedAssetId`.
6. **`AccommodationServicesModule`**:
   - Зв'язок житло-послуга (спеціальна ціна `specialPrice`, `isFreeWithStay`, `isExclusiveToGuests`).
7. **`SeasonalRatesModule` & `DiscountRulesModule` & `BlackoutDatesModule`**:
   - Створення святкових періодів, знижок за тривалість (LOS) та закриття дат на ремонт.

---

### Фаза 4: Двигун тарифних планів та ціноутворення (Pricing Engine)

Створюємо ізольований модуль `PricingModule` із сервісом `PricingEngineService`.

#### Що робить алгоритм:
1. Отримує `accommodationId` або `serviceId`, діапазон дат `[checkIn, checkOut]` та кількість гостей `guestCount`.
2. Визначає діючий тариф:
   - Якщо об'єкт має `pricingTemplateId` — бере ціни з шаблону `PricingTemplate`.
   - Якщо ні — бере індивідуальні ціни об'єкта.
3. Для кожної доби/ночі:
   - Перевіряє, чи день є вихідним (Пт, Сб).
   - Шукає активний `SeasonalRate` (наприклад, свято Новий Рік). Якщо є — бере ціну сезону. Якщо немає — базову (будень чи вихідний).
   - Додає доплату за додаткових гостей: `(guestCount - capacityIncluded) * extraGuestFee`.
4. Для послуг: додає доплату за додаткові години `extraHours * pricePerExtraHour`.
5. Застосовує активні знижки `DiscountRule` (наприклад, від 3 ночей -10%).
6. Повертає детальний breakdown по днях і загальну суму.

---

### Фаза 5: Двигун розрахунку доступності та календарів (Availability Engine)

Створюємо модуль `AvailabilityModule`.

#### Кроки:
1. **Утиліти часових поясів (`src/common/utils/timezone.util.ts`)**:
   - Робота з локальним часом локації (`date-fns-tz`) з конвертацією в UTC для бази даних.
2. **`AccommodationAvailabilityEngine`**:
   - Розрахунок добового календаря для купола/котеджу.
   - Ніч недоступна, якщо:
     - Є активне замовлення в `OrderItem` (з урахуванням `cleaningBufferMin`).
     - Є `BlackoutDate`.
     - Спільний фізичний ресурс `sharedAssetId` зайнятий.
3. **`ServiceAvailabilityEngine`**:
   - Генерація сітки слотів з урахуванням робочих годин `workStartHour` .. `workEndHour` та кроку сеансу.
   - Слот недоступний, якщо:
     - Порушується `minNoticeHours`.
     - Перетинається з іншим сеансом з урахуванням `bufferBeforeMin` та `bufferAfterMin`.
     - **Конфлікт обладнання**: Інша послуга з цим самим `sharedAssetId` (наприклад, Джакузі замість Чана) зайнята в цей час.
     - **Ексклюзивність**: Послуга має `isExclusiveToGuests: true`, а котедж зайнятий.
4. **Публічний ендпоінт пошуку**:
   - `GET /public/availability/search?locationId=...&startDate=...&endDate=...&guests=...` — повертає список вільних об'єктів із точними цінами.

---

### Фаза 6: Кошик та ACID-чекаут із захистом від Race Conditions

Створюємо модулі `CartModule` та `OrdersModule`.

#### Крок 6.1: Кошик (`CartService`)
- Додавання житла, додаткових послуг (Add-ons) та платних опцій за токеном `cartToken`.
- Валідація сумісності елементів між собою.
- Розрахунок попередньої вартості через `PricingEngineService`.

#### Крок 6.2: Оформлення (`CheckoutService`) — ACID Транзакція
> 🔒 **Захист від подвійного бронювання (Double Booking)**:
> Використовуємо інтерактивну транзакцію `prisma.$transaction`.

**Алгоритм оформлення**:
1. Усередині транзакції виконуємо фінальну повторну перевірку доступності обраних дат/слотів.
2. Якщо будь-який слот вже зайнятий іншим користувачем — викидаємо `409 Conflict ("Слот щойно забронювали")`.
3. Розраховуємо актуальну фінальну суму через `PricingEngineService` (гарантія 100% відповідності ціни).
4. Створюємо `Order` зі статусом `PENDING` та `expiresAt = now + 15 хвилин`.
5. Створюємо `OrderItem` із технологічними часовими рамками `blockStartTime` та `blockEndTime` (з урахуванням буферів) та записуємо `sharedAssetId`.
6. Створюємо `OrderItemOption` для додаткових товарів.
7. Повертаємо `orderId` та лінк на оплату.

---

### Фаза 7: Модуль оплат, Вебхуки та Життєвий цикл замовлення

Створюємо модуль `PaymentsModule`.

#### Кроки:
1. **Інтерфейс платіжного шлюзу (`PaymentGateway`)**:
   - Методи: `createPaymentSession(order)`, `verifyWebhook(headers, body)`.
   - Реалізація `MockPaymentGateway` (для тестів/розробки) та `StripePaymentGateway` / `LiqPayGateway`.
2. **Обробка Webhook (`POST /payments/webhook/:provider`)**:
   - Перевірка підпису вебхуку.
   - При успішній оплаті: оновлення `Order`: `status = CONFIRMED`, `paymentStatus = PAID`.
   - При невдалій оплаті: `paymentStatus = FAILED`.

---

### Фаза 8: Фонові процеси та Cron (TTL очистка слотів)

Використовуємо `@nestjs/schedule` (`npm i @nestjs/schedule`).

#### Кроки:
1. **Реєстрація `ScheduleModule.forRoot()`** у `app.module.ts`.
2. **Створення задачі `OrderCleanupTask` (`src/tasks/order-cleanup.task.ts`)**:
   ```typescript
   @Injectable()
   export class OrderCleanupTask {
     private readonly logger = new Logger(OrderCleanupTask.name);

     constructor(private readonly prisma: PrismaService) {}

     // Запуск кожну хвилину
     @Cron(CronExpression.EVERY_MINUTE)
     async releaseExpiredPendingOrders() {
       const now = new Date();
       const result = await this.prisma.order.updateMany({
         where: {
           status: OrderStatus.PENDING,
           expiresAt: { lt: now },
         },
         data: {
           status: OrderStatus.CANCELLED,
         },
       });

       if (result.count > 0) {
         this.logger.log(`Автоматично скасовано ${result.count} прострочених замовлень.`);
       }
     }
   }
   ```

---

### Фаза 9: Публічний каталог та клієнтське API

Створюємо модуль `CatalogModule`.

#### Кроки:
1. `GET /public/locations/:id` — отримання публічної інформації про комплекс (фото, опис, робочі години).
2. `GET /public/locations/:id/catalog` — список усіх активних купольних будиночків та послуг із фотографіями, місткістю та базовими цінами.
3. Підключення кешування `@nestjs/cache-manager` для оптимізації частих публічних запитів.

---

### Фаза 10: Тестування (Unit + E2E), Swagger та Docker

#### Кроки:
1. **Unit-тести ядра (Jest)**:
   - `pricing-engine.spec.ts`: тестування вихідних днів, святкових періодів, доплат за гостей, знижок за 3+ ночі.
   - `availability-engine.spec.ts`: тестування перетину буферів та блокування `SharedAsset` (чан/джакузі).
2. **E2E Інтеграційні тести (Supertest)**:
   - Повний флоу: `Створення шаблону -> Створення купола -> Пошук доступності -> Чекаут -> Вебхук оплати -> Перевірка зайнятості слоту`.
3. **Production Dockerfile**:
   - Multi-stage build (build stage + minimal node runner stage).
   - Health-check ендпоінт `/health` через `@nestjs/terminus`.

---

## 5. Критичні нюанси та вирішення підводних каменів

| Нюанс | Чому виникає | Як вирішено в цьому плані |
|---|---|---|
| **Конфлікт обладнання (Чан/Джакузі)** | Кілька послуг ділять одну фізичну чашу на терасі | Патерн `SharedAsset`: обидві послуги мають однаковий `sharedAssetId`. Зайнятість однієї автоматично блокує іншу |
| **Редагування 5-7 однакових куполів** | Власнику незручно міняти ціни окремо в кожному котеджі | Патерн `PricingTemplate` (Тарифний план): зміна ціни в одному шаблоні оновлює всі 7 куполів |
| **Гонка бронювань (Race Condition)** | Одночасне натискання "Забронювати" двома гостями | Інтерактивна транзакція `prisma.$transaction` з повторною перевіркою зайнятості слоту перед записом |
| **Завислі слоти при закритті вкладки оплати** | Гість не завершив платіж | Поле `expiresAt` на моделі `Order` (TTL 15 хв) + щохвилинний Cron-таск переводить у `CANCELLED` |
| **Плутанина з часовими поясами (DST)** | Сервер у UTC, а глемпінг у `Europe/Kyiv` | Усі дати в базі зберігаються в UTC, а генерація слотів та розрахунок ночей виконується через `date-fns-tz` за таймзоною локації |
| **Float-помилки в грошах** | Розрахунок `Number()` у JS може давати `2999.999999` | Prisma тип `Decimal(10,2)` + фіксоване округлення до 2 знаків або використання копійок |

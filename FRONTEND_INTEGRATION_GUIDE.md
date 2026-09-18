# 🌟 GlamPick — Повний посібник інтеграції для Фронтенду (Frontend Integration Guide)

> Цей документ створено для фронтенд-розробника або ШІ-асистента, який розроблятиме клієнтську частину (Next.js / React / React Native / Vue) для платформи **GlamPick**.  
> Він містить вичерпний опис усіх ендпоінтів бекенду, структуру DTO, логіку авторизації із сесіями та рефреш-токенами, протокол WebSockets у реальному часі та покрокові сценарії взаємодії.

---

## 🛠️ 1. Швидкий старт та базові константи

- **Base URL API**: `http://localhost:5000/api`
- **WebSocket Gateway URL**: `ws://localhost:5000` (Socket.IO namespace за замовчуванням)
- **Інтерактивна документація Swagger**: `http://localhost:5000/api/docs`
- **Експорт OpenAPI JSON**: файл `swagger.json` у корені бекенду або за адресою `http://localhost:5000/api/docs-json`
- **Формат передачі даних**: `Content-Type: application/json` (для фото — `multipart/form-data`)

### Рекомендований стек фронтенду:
- **Фреймворк**: Next.js 15 (App Router) або Vite + React 19
- **Стилі**: Tailwind CSS + shadcn/ui (Radix UI)
- **Стейт-менеджмент та запити**: TanStack Query (React Query v5) + Zustand
- **HTTP-клієнт**: Axios з інтерцептором автооновлення токенів
- **WebSockets**: `socket.io-client` (^4.8)
- **Календар**: `date-fns` + кастомна сітка днів або `react-day-picker`

---

## 🔐 2. Авторизація, Сесії та Інтерцептор Axios

Система використовує **Bearer JWT** для доступу та **Refresh токени** із збереженням сесій у PostgreSQL.

### Схема токенів:
- **`accessToken`**: час життя **3 години** (передається у заголовку `Authorization: Bearer <accessToken>`).
- **`refreshToken`**: час життя **30 днів** (зберігається у `localStorage` або secure cookie).
- **Rate Limit**: макс. 5 спроб входу за хвилину.

### Готовий код клієнта Axios (`apiClient.ts`):
```typescript
import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Додавання токена до кожного запиту
apiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('glampick_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Автоматичне оновлення токена при отриманні 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('glampick_refresh_token');

      if (refreshToken) {
        try {
          const res = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
          const { accessToken, refreshToken: newRefreshToken } = res.data;

          localStorage.setItem('glampick_access_token', accessToken);
          localStorage.setItem('glampick_refresh_token', newRefreshToken);

          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return apiClient(originalRequest);
        } catch (refreshErr) {
          // Сесія застаріла або відкликана
          localStorage.removeItem('glampick_access_token');
          localStorage.removeItem('glampick_refresh_token');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);
```

---

## ⚡ 3. WebSockets у реальному часі (`EventsGateway`)

Підключення для миттєвого блокування та вивільнення слотів у календарі гостей:

```typescript
import { io, Socket } from 'socket.io-client';

export const socket: Socket = io('http://localhost:5000', {
  transports: ['websocket'],
});

// 1. При відкритті сторінки конкретної локації підключаємося до кімнати:
socket.emit('joinLocation', locationId);

// 2. При виході зі сторінки:
socket.emit('leaveLocation', locationId);

// 3. Підписка на події в реальному часі:
// Гість перейшов до чекауту — слот блокується на 15 хв
socket.on('slot:hold', (data: { orderId: string; holdUntil: string }) => {
  // data.holdUntil — дата ISO (TTL 15 хв)
  // Позначити слоти/ночі замовлення як "тимчасово зайняті" в UI
});

// 15 хв минуло або гість скасував чекаут — слот знову вільний
socket.on('slot:release', (data: { orderId: string }) => {
  // Розблокувати слоти в UI без перезавантаження сторінки
});

// Замовлення успішно оплачено або підтверджено хостом
socket.on('slot:booked', (data: { orderId: string }) => {
  // Позначити слоти як "остаточно заброньовані"
});
```

---

## 📚 4. Повний каталог API ендпоінтів (API Reference)

---

### РІВЕНЬ 1: Публічний каталог вітрини (`Catalog`)
*Усі методи публічні, не вимагають авторизації.*

#### 1.1. Список активних комплексів відпочинку
- **Маршрут**: `GET /api/catalog/locations`
- **Призначення**: Головна сторінка сервісу / список комплексів.
- **Відповідь `200 OK`**:
```json
[
  {
    "id": "loc-uuid-1",
    "name": "Карпатський Релакс Глемпінг",
    "description": "Еко-куполи посеред соснового лісу з приватними чанами.",
    "address": "вул. Гірська, 14",
    "city": "Яремче",
    "phone": "+380501112233",
    "images": ["/uploads/locations/hero.jpg"],
    "currency": "UAH",
    "allowManualBooking": true,
    "allowDeposit": true,
    "depositPercent": 30,
    "_count": {
      "accommodations": 4,
      "services": 2
    }
  }
]
```

#### 1.2. Детальна сторінка комплексу
- **Маршрут**: `GET /api/catalog/locations/:id`
- **Призначення**: Шапка сторінки комплексу, галерея, правила та контакти.
- **Відповідь `200 OK`**:
```json
{
  "id": "loc-uuid-1",
  "name": "Карпатський Релакс Глемпінг",
  "description": "...",
  "address": "вул. Гірська, 14",
  "city": "Яремче",
  "phone": "+380501112233",
  "images": ["/uploads/locations/hero.jpg"],
  "timezone": "Europe/Kiev",
  "currency": "UAH",
  "workStartHour": 9,
  "workEndHour": 23,
  "maxDaysInAdvance": 180,
  "allowManualBooking": true,
  "allowDeposit": true,
  "depositPercent": 30
}
```

#### 1.3. Список будиночків / куполів комплексу
- **Маршрут**: `GET /api/catalog/locations/:id/accommodations`
- **Призначення**: Вітрина житла на сторінці локації.
- **Відповідь `200 OK`**:
```json
[
  {
    "id": "acc-uuid-1",
    "name": "Купольний котедж «Схід сонця»",
    "description": "Панорамний купол з видом на гори, власна тераса з чаном.",
    "images": ["/uploads/accommodations/dome1.jpg"],
    "area": 36,
    "bedrooms": 1,
    "capacityIncluded": 2,
    "capacityMax": 4,
    "minNights": 1,
    "checkInTime": "14:00",
    "checkOutTime": "11:00",
    "pricePerNight": 5000
  }
]
```

#### 1.4. Послуги для замовлення «з вулиці» (Standalone)
- **Маршрут**: `GET /api/catalog/locations/:id/services`
- **Призначення**: Бронювання чану чи сауни на 2 години без ночівлі в будиночку.
- **Відповідь `200 OK`**:
```json
[
  {
    "id": "srv-uuid-1",
    "name": "Карпатський чан на травах",
    "description": "Чан на дровах з карпатським збором трав та виходом до річки.",
    "category": "HOT_TUB",
    "price": 3500,
    "durationMinutes": 120,
    "pricePerExtraHour": 1000,
    "options": [
      { "id": "opt-1", "name": "Цитрусове наповнення", "price": 500 },
      { "id": "opt-2", "name": "Хвойний екстракт", "price": 400 }
    ]
  }
]
```

#### 1.5. Аддони для обраного будиночка (Пакетні послуги для мешканців)
- **Маршрут**: `GET /api/catalog/accommodations/:id/addons`
- **Призначення**: Чекбокси додаткових послуг при бронюванні конкретного котеджу (наприклад, чан на весь вечір за спец-ціною +1500 грн замість 3500 грн).
- **Відповідь `200 OK`**:
```json
[
  {
    "serviceId": "srv-uuid-1",
    "name": "Власний чан на терасі",
    "description": "Розпалюється на вечір, безлімітний релакс.",
    "category": "HOT_TUB",
    "price": 1500,
    "isFreeWithStay": false,
    "isUnlimitedTime": true,
    "baseDurationMinutes": 120,
    "options": [
      { "id": "opt-1", "name": "Цитрусове наповнення", "price": 500 }
    ]
  }
]
```

---

### РІВЕНЬ 2: Двигун доступності (`Availability`)

#### 2.1. Календар зайнятості котеджу на місяць (з ціною за ніч)
- **Маршрут**: `GET /api/availability/accommodation-calendar`
- **Query параметри**:
  - `accommodationId`: string (UUID)
  - `year`: number (напр. 2026)
  - `month`: number (1-12)
- **Відповідь `200 OK`**:
```json
{
  "accommodationId": "acc-uuid-1",
  "year": 2026,
  "month": 9,
  "days": [
    {
      "date": "2026-09-19",
      "isAvailable": true,
      "price": 5000,
      "minNights": 1
    },
    {
      "date": "2026-09-20",
      "isAvailable": false,
      "price": 6000,
      "reason": "BOOKED"
    }
  ]
}
```

#### 2.2. Погодинні слоти послуги на день (чан / сауна)
- **Маршрут**: `GET /api/availability/service-slots`
- **Query параметри**:
  - `serviceId`: string (UUID)
  - `date`: string (`YYYY-MM-DD`)
- **Відповідь `200 OK`**:
```json
{
  "serviceId": "srv-uuid-1",
  "date": "2026-09-19",
  "slots": [
    { "startTime": "10:00", "endTime": "12:00", "isAvailable": true },
    { "startTime": "13:00", "endTime": "15:00", "isAvailable": false, "reason": "COLLISION_SHARED_ASSET" },
    { "startTime": "16:00", "endTime": "18:00", "isAvailable": true }
  ]
}
```

#### 2.3. Пошук вільних котеджів комплексу на діапазон дат
- **Маршрут**: `GET /api/availability/search`
- **Query параметри**:
  - `locationId`: string (UUID)
  - `checkInDate`: string (`YYYY-MM-DD`)
  - `checkOutDate`: string (`YYYY-MM-DD`)
  - `guests`: number (напр. 2)
- **Відповідь `200 OK`**: повертає список вільних об'єктів з порахованою фінальною сумою за весь період.

---

### РІВЕНЬ 3: Розрахунок вартості (`Pricing`)

#### 3.1. Попередній розрахунок проживання (перед чекаутом)
- **Маршрут**: `POST /api/pricing/calculate/accommodation`
- **Тіло запиту**:
```json
{
  "accommodationId": "acc-uuid-1",
  "checkInDate": "2026-09-19",
  "checkOutDate": "2026-09-21",
  "guestsCount": 3
}
```
- **Відповідь `200 OK`**:
```json
{
  "basePriceTotal": 10000,
  "extraGuestsFee": 1000,
  "discountAmount": 1100,
  "finalPrice": 9900,
  "nightsCount": 2,
  "depositAmount": 2970,
  "breakdown": [
    { "date": "2026-09-19", "price": 5000, "isWeekend": false },
    { "date": "2026-09-20", "price": 5000, "isWeekend": false }
  ]
}
```

---

### РІВЕНЬ 4: Чекаут та Замовлення (`Orders`)

#### 4.1. Отримати політику оплати локації
- **Маршрут**: `GET /api/orders/checkout-config/:locationId`
- **Відповідь `200 OK`**:
```json
{
  "locationId": "loc-uuid-1",
  "allowManualBooking": true,
  "allowDeposit": true,
  "depositPercent": 30,
  "currency": "UAH"
}
```
*Якщо `allowManualBooking: true`, показуємо гостю перемикач: «Оплатити онлайн» або «Підтвердити по телефону без оплати».*  
*Якщо `allowDeposit: true`, показуємо: «Оплатити 100%» або «Сплатити завдаток 30%».*

#### 4.2. Створення замовлення (Чекаут без обов'язкової реєстрації)
- **Маршрут**: `POST /api/orders`
- **Тіло запиту**:
```json
{
  "locationId": "loc-uuid-1",
  "guestName": "Олександр Шевченко",
  "guestEmail": "guest@example.com",
  "guestPhone": "+380509876543",
  "notes": "Будемо орієнтовно о 16:00, підготуйте чан на 19:00",
  "bookingType": "ONLINE_PAYMENT", // або "MANUAL_CONFIRMATION"
  "paymentType": "DEPOSIT",        // або "FULL", "ON_ARRIVAL"
  "items": [
    {
      "type": "ACCOMMODATION",
      "accommodationId": "acc-uuid-1",
      "startDate": "2026-09-19",
      "endDate": "2026-09-21",
      "guestsCount": 2
    },
    {
      "type": "SERVICE",
      "serviceId": "srv-uuid-1",
      "accommodationId": "acc-uuid-1", // вказується, якщо це аддон до котеджу
      "isUnlimitedTime": true,         // безлімітний вечірній чан для мешканців
      "startDate": "2026-09-19",
      "optionIds": ["opt-1"]
    }
  ]
}
```
- **Відповідь `201 Created`**:
```json
{
  "id": "ord-uuid-123",
  "status": "PENDING_PAYMENT", // або "PENDING_CONFIRMATION" при ручному
  "paymentStatus": "UNPAID",
  "totalPrice": 11400,
  "depositAmount": 3420,
  "cancellationSecretToken": "secret-uuid-token",
  "expiresAt": "2026-09-18T18:45:00.000Z" // TTL 15 хв для кроку оплати
}
```

#### 4.3. Перегляд електронного квитка за токеном
- **Маршрут**: `GET /api/orders/track/:token`
- **Призначення**: Сторінка `/booking/:token` гостя для перегляду статусу, деталей заїзду та контактів.

#### 4.4. Самостійне скасування замовлення гостем
- **Маршрут**: `POST /api/orders/cancel`
- **Тіло запиту**: `{ "cancellationSecretToken": "secret-uuid-token" }`

---

### РІВЕНЬ 5: Оплати (`Payments`)

#### 5.1. Ініціалізація оплати замовлення
- **Маршрут**: `POST /api/payments/initiate/:orderId`
- **Тіло запиту**: `{ "provider": "MONOBANK" }` або `{ "provider": "MOCK" }`
- **Відповідь `200 OK`**:
```json
{
  "orderId": "ord-uuid-123",
  "checkoutUrl": "https://pay.mbnk.biz/invoice-id-xyz", // Редирект гостя на оплату
  "expiresAt": "2026-09-18T18:45:00.000Z"
}
```

#### 5.2. Емуляція тестової оплати (для Demo та Dev режиму)
- `POST /api/payments/mock/success/:orderId` — симулює успішне списання коштів та переводить замовлення в `CONFIRMED`.
- `POST /api/payments/mock/fail/:orderId` — симулює відхилення картки.

---

### РІВЕНЬ 6: Авторизація та Керування сесіями (`Auth`)

- `POST /api/auth/login` (Body: `{ email, password }`) -> `{ accessToken, refreshToken, user }`
- `POST /api/auth/register` (Body: `{ email, password, name, phone, role }`)
- `POST /api/auth/refresh` (Body: `{ refreshToken }`) -> `{ accessToken, refreshToken, user }`
- `POST /api/auth/logout` (Body: `{ refreshToken }`) -> `{ message: "Успішний вихід із системи" }`
- `POST /api/auth/logout-all` (Заголовок: `Bearer <token>`) -> вихід з усіх пристроїв.
- `GET /api/auth/me` (Заголовок: `Bearer <token>`) -> профіль авторизованого користувача.

---

### РІВЕНЬ 7: B2B Адмін-панель хоста (Керування замовленнями та об'єктами)
*Усі маршрути вимагають заголовок `Authorization: Bearer <token>`.*

#### 7.1. Керування замовленнями комплексу (`AdminOrders`)
- `GET /api/locations/:locationId/admin/orders` — список замовлень локації з фільтрами (`?status=...&startDate=...&endDate=...`).
- `GET /api/admin/orders/:id` — повна картка замовлення з контактами та складом послуг.
- `PATCH /api/admin/orders/:id/confirm` — **Кнопка "Підтвердити"** (для замовлень з ручним підтвердженням).
- `PATCH /api/admin/orders/:id/mark-paid` — **Кнопка "Позначити оплаченим"** (якщо гість сплатив готівкою/терміналом на місці).
- `PATCH /api/admin/orders/:id/cancel` — **Кнопка "Скасувати"**.
- `POST /api/admin/orders/:id/items` — **Додати послугу вручну** (наприклад, гості вже заселилися і попросили розпалити чан або додати віники).

#### 7.2. Завантаження фотографій (`Uploads`)
- `POST /api/uploads/image` (form-data: `file`, `folder: accommodations | locations | services`) -> `{ url: "/uploads/accommodations/abc.webp" }`
- `POST /api/uploads/images` (form-data: `files` до 10 фото, `folder`) -> `{ urls: [...] }`
- `DELETE /api/uploads` (Body: `{ "url": "/uploads/accommodations/abc.webp" }`)

#### 7.3. Підключення власного ФОП/еквайрингу хоста (`Locations`)
- `PATCH /api/locations/:id`
- **Тіло запиту**:
```json
{
  "paymentMerchantToken": "mb_token_live_xyz...", // Персональний токен еквайрингу хоста з кабінету Monobank
  "allowManualBooking": true,                      // Дозволити ручне підтвердження без передоплати
  "allowDeposit": true,                            // Дозволити приймати завдаток замість 100%
  "depositPercent": 30                             // Розмір завдатку у %
}
```
*Коли гість оплачує котедж цієї локації, система формує інвойс саме за токеном цього хоста — гроші гостей надходять напряму на рахунок ФОП хоста!*

---

### РІВЕНЬ 8: Тарифи та Підписки SaaS для хостів (`Subscriptions`)
*Оплати підписок надходять напряму на розрахунковий рахунок ФОП платформи GlamPick.*

#### 8.1. Список тарифних планів платформи
- **Маршрут**: `GET /api/subscriptions/plans` (Публічний)
- **Відповідь `200 OK`**:
```json
[
  {
    "tier": "FREE",
    "name": "Базовий (Free)",
    "priceMonthly": 0,
    "maxAccommodations": 1,
    "features": ["1 купол або котедж", "Ручне підтвердження замовлень", "Базовий календар"]
  },
  {
    "tier": "STANDARD",
    "name": "Стандарт (Standard)",
    "priceMonthly": 800,
    "maxAccommodations": 5,
    "features": ["До 5 котеджів", "Власний еквайринг Monobank на ФОП", "Погодинні послуги (чани/бані)", "Resend Email-сповіщення", "WebSockets живі слоти"]
  },
  {
    "tier": "EXTENDED",
    "name": "Профі (Extended)",
    "priceMonthly": 2000,
    "maxAccommodations": 9999,
    "features": ["Необмежено котеджів", "Власний домен", "Пріоритет у каталозі", "Розширена аналітика", "Підтримка 24/7"]
  }
]
```

#### 8.2. Статус поточної підписки хоста
- **Маршрут**: `GET /api/subscriptions/my` (Заголовок: `Bearer <token>`)
- **Відповідь `200 OK`**:
```json
{
  "tier": "STANDARD",
  "isExpired": false,
  "expiresAt": "2026-10-18T19:00:00.000Z",
  "daysRemaining": 30,
  "plan": { ... }
}
```

#### 8.3. Створення рахунку на підписку (Checkout)
- **Маршрут**: `POST /api/subscriptions/checkout` (Заголовок: `Bearer <token>`)
- **Тіло запиту**:
```json
{
  "tier": "STANDARD",
  "periodMonths": 1,   // від 1 до 12 місяців
  "provider": "MOCK"  // "MOCK" у режимі розробки, "MONOBANK" для бойового ФОП платформи
}
```
- **Відповідь `201 Created`**:
```json
{
  "invoiceId": "inv-uuid-123",
  "tier": "STANDARD",
  "periodMonths": 1,
  "amount": 800,
  "currency": "UAH",
  "checkoutUrl": "/api/subscriptions/mock/success/inv-uuid-123"
}
```

#### 8.4. Симуляція оплати підписки в один клік (для тестування)
- **Маршрут**: `POST /api/subscriptions/mock/success/:invoiceId`
- **Призначення**: Миттєво переводить статус у `PAID`, оновлює тариф хоста в базі на `STANDARD` та подовжує термін підписки на +30 днів (множиться на кількість місяців).

#### 8.5. Історія рахунків та квитанцій хоста
- **Маршрут**: `GET /api/subscriptions/invoices` (Заголовок: `Bearer <token>`)

---

## 🧭 5. Карта основних сторінок фронтенду (UI Pages & Components)

```mermaid
flowchart TD
  Home["/ (Головна: Вітрина комплексів)"] --> LocationPage["/locations/:id (Сторінка глемпінгу)"]
  
  LocationPage --> AccModal["Бронювання котеджу (/book/cottage)"]
  LocationPage --> SrvModal["Бронювання послуги (/book/service)"]
  
  AccModal --> DatePicker["Вибір дат (Accommodation Calendar)"]
  DatePicker --> AddonPicker["Вибір вечірніх чанів/бань (Add-ons)"]
  AddonPicker --> PricePreview["Калькулятор ціни (Pricing Engine)"]
  PricePreview --> Checkout["Чекаут (Ім'я, Телефон, Вибір типу оплати)"]
  
  Checkout --> PayGate["Оплата Monobank / Mock"]
  PayGate --> TicketPage["/booking/:token (Електронний квиток гостя)"]
  
  HostLogin["/login (Вхід хоста)"] --> HostDashboard["/dashboard (Календар та бронювання)"]
  HostDashboard --> ManageOrders["Керування замовленнями (Confirm / Pay / Cancel)"]
  HostDashboard --> ManageUnits["Керування котеджами, послугами та цінами"]
```

---

## 💡 Поради для розробника фронтенду:
1. **Збереження стану кошика**: Використовуйте `Zustand` для збереження обраного котеджу, дат заїзду та обраних аддонів, щоб при переході між сторінками стан бронювання не скидався.
2. **Таймер на кроці оплати**: Отримавши `expiresAt` з `POST /api/orders`, запустіть 15-хвилинний зворотний відлік на екрані. Якщо таймер закінчується — сповістіть користувача про розблокування слотів.
3. **Електронний квиток**: Збережіть `cancellationSecretToken` у `localStorage` після успішного чекауту, щоб користувач міг повернутися до свого квитка за адресою `/my-booking` навіть без переходу з email.

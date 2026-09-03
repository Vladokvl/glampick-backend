# Prisma Next (Prisma 8) — Шпаргалка та гайд

У цьому проєкті використовується нова версія **Prisma Next (Prisma 8)** з архітектурою **Data Contracts**.

---

## 📁 Структура файлів

- `src/prisma/contract.prisma` — основний файл схеми (Data Contract). Тут описуються моделі.
- `src/prisma/contract.d.ts` — згенеровані типи для TypeScript та автокомпліту в IDE.
- `src/prisma/contract.json` — скомпільований маніфест контракту.
- `src/prisma/db.ts` — клієнт бази даних для запитів у коді.
- `prisma.config.ts` — глобальна конфігурація підключення та CLI.
- `.env` — змінні оточення (включаючи `DATABASE_URL`).

---

## 🔄 Таблиця відповідності команд (Старі vs Нові)

| Дія | Стара Prisma (v5/v6) | Нова Prisma Next (v8) | Що робить |
| :--- | :--- | :--- | :--- |
| **Push** (накатати зміни без міграцій) | `npx prisma db push` | `npx prisma db update` | Порівнює базу з контрактом і напряму оновлює таблиці |
| **Pull** (інтроспекція бази в схему) | `npx prisma db pull` | `npx prisma contract infer` | Зчитує живу схему БД і генерує `contract.prisma` |
| **Generate** (генерація типів) | `npx prisma generate` | `npx prisma contract emit` | Оновлює типи `contract.d.ts` та артефакт `contract.json` |
| **Міграції (планування)** | `npx prisma migrate dev` | `npx prisma migration plan` | Планує версійовану міграцію на основі змін контракту |
| **Міграції (застосування)** | `npx prisma migrate deploy` | `npx prisma db migrate` | Застосовує заплановані міграції на базу |
| **Перегляд живої схеми БД** | — | `npx prisma db schema` | Показує структуру БД прямо в консолі (read-only) |
| **Форматування схеми** | `npx prisma format` | `npx prisma contract format` | Форматує файл `contract.prisma` |

---

## 🚀 Щоденний робочий процес (Workflow)

### 1. Швидка розробка (аналог `db push`)

Коли ви локально змінюєте або створюєте нові моделі:

1. Відкрийте `src/prisma/contract.prisma` та внесіть зміни:
   ```prisma
   model User {
     id        Int      @id @default(autoincrement())
     email     String   @unique
     username  String?
     createdAt DateTime @default(now())
   }
   ```
2. Згенеруйте оновлені типи для TypeScript:
   ```bash
   npx prisma contract emit
   ```
3. Застосуйте зміни до бази даних:
   ```bash
   npx prisma db update
   ```

---

### 2. Інтроспекція бази (аналог `db pull`)

Якщо структури або таблиці вже створені в базі даних:
```bash
npx prisma contract infer
npx prisma contract emit
```

---

### 3. Робота через міграції (Production workflow)

1. Внесіть зміни у `src/prisma/contract.prisma`.
2. Створіть план міграції:
   ```bash
   npx prisma migration plan
   ```
3. Застосуйте міграції:
   ```bash
   npx prisma db migrate
   ```

---

## 💻 Робота з базою у коді NestJS

Замість `new PrismaClient()` використовується експорт із `src/prisma/db`:

```typescript
import { db } from './src/prisma/db';

// Знайти перший запис за умовою
const user = await db.orm.public.User
  .where({ email: 'test@example.com' })
  .first();

// Отримати список усіх записів
const users = await db.orm.public.User
  .findMany();

// Створити новий запис
const newUser = await db.orm.public.User
  .create({
    email: 'new@example.com',
    username: 'john',
  });
```

---

## 🐳 Docker та оточення

Перед виконанням команд переконайтеся, що контейнер із PostgreSQL запущений:

```bash
docker compose up -d
```

Формат рядка підключення в `.env` (без змінних `${...}`):
```env
DATABASE_URL="postgresql://glam_user:secretpassword@localhost:5432/glam_db?schema=public"
```

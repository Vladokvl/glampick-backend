export interface EmailOrderDetails {
  id: string;
  guestName?: string | null;
  guestEmail?: string | null;
  guestPhone?: string | null;
  locationName: string;
  locationPhone?: string | null;
  totalPrice: number | string;
  depositAmount?: number | string | null;
  currency: string;
  publicToken?: string | null;
  cancellationSecretToken?: string | null;
  checkInDate?: string | null;
  checkOutDate?: string | null;
}

const getFrontendUrl = () => process.env.FRONTEND_URL || 'https://glampick.zhovtok.work';

const baseEmailWrapper = (content: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
    .header { background: #1A1A1E; color: #C09A18; padding: 28px 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
    .content { padding: 32px 24px; line-height: 1.6; }
    .card { background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px; margin: 20px 0; }
    .btn { display: inline-block; background: #C09A18; color: #1A1A1E !important; padding: 12px 28px; text-decoration: none; border-radius: 12px; font-weight: 700; text-align: center; margin-top: 16px; }
    .secret-box { background: #ECECEE; border-radius: 8px; padding: 10px 14px; font-family: monospace; font-size: 13px; font-weight: 700; color: #1A1A1E; display: inline-block; margin-top: 6px; }
    .footer { text-align: center; padding: 24px; font-size: 12px; color: #64748b; background: #f8fafc; border-top: 1px solid #f1f5f9; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>GlamPick</h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>Дякуємо, що обрали відпочинок разом із платформою GlamPick.</p>
    </div>
  </div>
</body>
</html>
`;

export function getOrderReceivedHtml(order: EmailOrderDetails): string {
  const token = order.publicToken || order.cancellationSecretToken;
  const manageLink = token
    ? `${getFrontendUrl()}/booking/${token}`
    : getFrontendUrl();

  return baseEmailWrapper(`
    <h2>Заявку на бронювання прийнято! 🌲</h2>
    <p>Вітаємо, <strong>${order.guestName ?? 'Шановний госте'}</strong>!</p>
    <p>Вашу заявку на відпочинок у комплексі <strong>${order.locationName}</strong> успішно зареєстровано.</p>
    <div class="card">
      <p><strong>Номер замовлення:</strong> #${order.id.slice(0, 8)}</p>
      ${order.checkInDate ? `<p><strong>Дати проживання:</strong> ${order.checkInDate} — ${order.checkOutDate}</p>` : ''}
      <p><strong>Сума до сплати:</strong> ${order.totalPrice} ${order.currency}</p>
      ${
        order.cancellationSecretToken
          ? `<p style="margin-top: 12px; margin-bottom: 4px; font-size: 12px; color: #64748b;">Ваш секретний код скасування (збережіть його):</p><span class="secret-box">${order.cancellationSecretToken}</span>`
          : ''
      }
    </div>
    <p>Хост комплексу зв'яжеться з вами за вказаним номером (${order.guestPhone ?? ''}) для узгодження деталей та підтвердження бронювання.</p>
    <div style="text-align: center;">
      <a href="${manageLink}" class="btn">Відкрити електронний квиток</a>
    </div>
  `);
}

export function getOrderConfirmedHtml(order: EmailOrderDetails): string {
  const token = order.publicToken || order.cancellationSecretToken;
  const manageLink = token
    ? `${getFrontendUrl()}/booking/${token}`
    : '#';

  return baseEmailWrapper(`
    <h2>Бронювання підтверджено! 🎉</h2>
    <p>Вітаємо, <strong>${order.guestName ?? 'Шановний госте'}</strong>!</p>
    <p>Ваше бронювання у комплексі <strong>${order.locationName}</strong> успішно підтверджено.</p>
    <div class="card">
      <p><strong>Номер замовлення:</strong> #${order.id.slice(0, 8)}</p>
      ${order.checkInDate ? `<p><strong>Заїзд:</strong> ${order.checkInDate}</p><p><strong>Виїзд:</strong> ${order.checkOutDate}</p>` : ''}
      <p><strong>Сплачено/Узгоджено:</strong> ${order.totalPrice} ${order.currency}</p>
      ${order.locationPhone ? `<p><strong>Телефон комплексу:</strong> ${order.locationPhone}</p>` : ''}
      ${
        order.cancellationSecretToken
          ? `<p style="margin-top: 12px; margin-bottom: 4px; font-size: 12px; color: #64748b;">Секретний код для скасування замовлення:</p><span class="secret-box">${order.cancellationSecretToken}</span>`
          : ''
      }
    </div>
    <p>Ви можете переглянути деталі бронювання, чек або поділитися посиланням із друзями:</p>
    <div style="text-align: center;">
      <a href="${manageLink}" class="btn">Переглянути електронний квиток</a>
    </div>
  `);
}

export function getOrderCancelledHtml(order: EmailOrderDetails): string {
  return baseEmailWrapper(`
    <h2>Бронювання скасовано</h2>
    <p>Шановний <strong>${order.guestName ?? 'госте'}</strong>,</p>
    <p>Ваше бронювання #${order.id.slice(0, 8)} у комплексі <strong>${order.locationName}</strong> було скасовано.</p>
    <div class="card">
      <p>Слоти та дати вивільнено у відкритому календарі.</p>
    </div>
    <p>Якщо у вас виникли запитання, будь ласка, зверніться до адміністрації комплексу за тел. ${order.locationPhone || ''}.</p>
  `);
}

export function getPasswordResetHtml(resetLink: string, recipientName?: string): string {
  return baseEmailWrapper(`
    <h2>Відновлення пароля на платформі GlamPick</h2>
    <p>Вітаємо, <strong>${recipientName ?? 'Користувачу'}</strong>!</p>
    <p>Ми отримали запит на скидання пароля для вашого облікового запису.</p>
    <p>Для створення нового пароля перейдіть за посиланням нижче (посилання дійсне протягом 1 години):</p>
    <div style="text-align: center; margin: 28px 0;">
      <a href="${resetLink}" class="btn">Встановити новий пароль</a>
    </div>
    <p style="font-size: 12px; color: #64748b;">Якщо ви не надсилали цей запит, просто проігноруйте цей лист. Ваш пароль залишиться незмінним.</p>
  `);
}

export function getHostNewBookingHtml(order: EmailOrderDetails): string {
  return baseEmailWrapper(`
    <h2>Нове бронювання у вашому комплексі! 🛎️</h2>
    <p>У комплексі <strong>${order.locationName}</strong> створено нове замовлення.</p>
    <div class="card">
      <p><strong>Гість:</strong> ${order.guestName ?? 'Не вказано'}</p>
      <p><strong>Телефон:</strong> ${order.guestPhone ?? 'Не вказано'}</p>
      <p><strong>Email:</strong> ${order.guestEmail ?? 'Не вказано'}</p>
      ${order.checkInDate ? `<p><strong>Дати:</strong> ${order.checkInDate} — ${order.checkOutDate}</p>` : ''}
      <p><strong>Сума:</strong> ${order.totalPrice} ${order.currency}</p>
    </div>
    <p>Увійдіть у панель керування, щоб переглянути деталі або підтвердити замовлення.</p>
  `);
}

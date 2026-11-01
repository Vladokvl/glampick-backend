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
  cancellationSecretToken?: string | null;
  checkInDate?: string | null;
  checkOutDate?: string | null;
}

const baseEmailWrapper = (content: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
    .header { background: #0f172a; color: #ffffff; padding: 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.5px; }
    .content { padding: 32px 24px; }
    .card { background: #f1f5f9; border-radius: 8px; padding: 16px; margin: 20px 0; }
    .btn { display: inline-block; background: #2563eb; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; text-align: center; margin-top: 16px; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #64748b; }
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
      <p>Дякуємо, що обрали відпочинок разом із GlamPick.</p>
    </div>
  </div>
</body>
</html>
`;

export function getOrderReceivedHtml(order: EmailOrderDetails): string {
  const manageLink = order.cancellationSecretToken
    ? `http://localhost:3000/orders/track/${order.cancellationSecretToken}`
    : 'http://localhost:3000';

  return baseEmailWrapper(`
    <h2>Заявку на бронювання прийнято! 🌲</h2>
    <p>Вітаємо, <strong>${order.guestName ?? 'Шановний госте'}</strong>!</p>
    <p>Вашу заявку на відпочинок у комплексі <strong>${order.locationName}</strong> успішно зареєстровано.</p>
    <div class="card">
      <p><strong>Номер замовлення:</strong> #${order.id.slice(0, 8)}</p>
      ${order.checkInDate ? `<p><strong>Дати проживання:</strong> ${order.checkInDate} — ${order.checkOutDate}</p>` : ''}
      <p><strong>Сума до сплати:</strong> ${order.totalPrice} ${order.currency}</p>
    </div>
    <p>Хост комплексу зв'яжеться з вами за вказаним номером (${order.guestPhone ?? ''}) для узгодження деталей та підтвердження бронювання.</p>
    <div style="text-align: center;">
      <a href="${manageLink}" class="btn">Відкрити електронний квиток</a>
    </div>
  `);
}

export function getOrderConfirmedHtml(order: EmailOrderDetails): string {
  const manageLink = order.cancellationSecretToken
    ? `http://localhost:3000/orders/track/${order.cancellationSecretToken}`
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
    </div>
    <p>Ви можете переглянути деталі бронювання, чек або за необхідності керувати ним за посиланням нижче:</p>
    <div style="text-align: center;">
      <a href="${manageLink}" class="btn">Переглянути квиток та керувати</a>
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
    <p>Якщо у вас виникли запитання, будь ласка, зверніться до адміністрації комплексу.</p>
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

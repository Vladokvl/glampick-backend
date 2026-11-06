import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import * as path from 'path';
import * as fs from 'fs';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  
  // Traefik reverse proxy real IP forwarding
  app.set('trust proxy', 1);
  app.enableShutdownHooks();

  // Security headers & CORS
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const allowedOrigins = [
    'https://glampick.zhovtok.work',
    'https://api.glampick.zhovtok.work',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3100',
    'http://localhost:5000',
  ];
  if (process.env.FRONTEND_URL) {
    allowedOrigins.push(process.env.FRONTEND_URL);
  }

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const isAllowed =
        allowedOrigins.includes(origin) ||
        origin.endsWith('.zhovtok.work') ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:');
      if (isAllowed) {
        return callback(null, true);
      }
      return callback(new Error(`CORS error: Origin ${origin} is not allowed`));
    },
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Serve uploaded files statically at /uploads/
  app.useStaticAssets(path.join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  // Swagger Documentation Setup
  const swaggerConfig = new DocumentBuilder()
    .setTitle('GlamPick Booking Engine API')
    .setDescription(
      'Повна інтерактивна документація REST API для SaaS-платформи бронювання відпочинку, глемпінгів та релакс-комплексів GlamPick.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Введіть JWT токен авторизації',
        in: 'header',
      },
      'JWT-auth',
    )
    .addTag('Auth', 'Аутентифікація та реєстрація хостів і адміністраторів')
    .addTag('Catalog', 'Публічний каталог локацій, будиночків та послуг для відвідувачів')
    .addTag('Orders', 'Публічний анонімний чекаут, трекінг квитка та скасування гостем')
    .addTag('Payments', 'Ініціалізація оплат та обробка вебхуків платіжних шлюзів')
    .addTag('Pricing', 'Двигун динамічного розрахунку вартості проживання та послуг')
    .addTag('Availability', 'Календарі зайнятості та слоти послуг без накладок')
    .addTag('Uploads', 'Завантаження фотографій житла та локацій')
    .addTag('Locations', 'Керування локаціями відпочинку (B2B Адмінка)')
    .addTag('Accommodations', 'Керування будиночками, котеджами та куполами (B2B Адмінка)')
    .addTag('Services', 'Керування погодинними послугами та опціями (B2B Адмінка)')
    .addTag('Admin Orders', 'Керування замовленнями комплексу хостом (B2B Адмінка)')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  fs.writeFileSync(path.join(process.cwd(), 'swagger.json'), JSON.stringify(document, null, 2));
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'GlamPick API Docs',
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') ?? 4000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
  console.log(`Swagger documentation available at: http://localhost:${port}/api/docs`);
}
void bootstrap();

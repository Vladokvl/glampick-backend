import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { LocationsModule } from './locations/locations.module';
import { SharedAssetsModule } from './shared-assets/shared-assets.module';
import { PricingTemplatesModule } from './pricing-templates/pricing-templates.module';
import { AccommodationsModule } from './accommodations/accommodations.module';
import { ServicesModule } from './services/services.module';
import { AccommodationServicesModule } from './accommodation-services/accommodation-services.module';
import { SpecialRulesModule } from './special-rules/special-rules.module';
import { AdminOrdersModule } from './admin-orders/admin-orders.module';
import { PricingModule } from './pricing/pricing.module';
import { AvailabilityModule } from './availability/availability.module';
import { UploadsModule } from './uploads/uploads.module';
import { EventsModule } from './events/events.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { ScheduleModule } from '@nestjs/schedule';
import { TasksModule } from './tasks/tasks.module';
import { NotificationsModule } from './notifications/notifications.module';
import { CatalogModule } from './catalog/catalog.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 60 секунд
        limit: 100, // дефолтний глобальний ліміт запитів
      },
    ]),
    UsersModule,
    AuthModule,
    LocationsModule,
    SharedAssetsModule,
    PricingTemplatesModule,
    AccommodationsModule,
    ServicesModule,
    AccommodationServicesModule,
    SpecialRulesModule,
    AdminOrdersModule,
    PricingModule,
    AvailabilityModule,
    UploadsModule,
    EventsModule,
    OrdersModule,
    PaymentsModule,
    TasksModule,
    NotificationsModule,
    CatalogModule,
    SubscriptionsModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

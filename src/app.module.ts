import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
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

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

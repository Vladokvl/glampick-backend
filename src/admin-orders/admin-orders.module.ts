import { Module } from '@nestjs/common';
import { AdminOrdersService } from './admin-orders.service';
import { AdminOrdersController } from './admin-orders.controller';
import { LocationsModule } from '@/locations/locations.module';
import { NotificationsModule } from '@/notifications/notifications.module';
import { EventsModule } from '@/events/events.module';

@Module({
  imports: [LocationsModule, NotificationsModule, EventsModule],
  providers: [AdminOrdersService],
  controllers: [AdminOrdersController],
  exports: [AdminOrdersService],
})
export class AdminOrdersModule {}

import { Module } from '@nestjs/common';
import { AdminOrdersService } from './admin-orders.service';
import { AdminOrdersController } from './admin-orders.controller';
import { LocationsModule } from '@/locations/locations.module';

@Module({
  imports: [LocationsModule],
  providers: [AdminOrdersService],
  controllers: [AdminOrdersController],
  exports: [AdminOrdersService],
})
export class AdminOrdersModule {}

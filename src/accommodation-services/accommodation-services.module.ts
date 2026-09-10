import { Module } from '@nestjs/common';
import { AccommodationServicesService } from './accommodation-services.service';
import { AccommodationServicesController } from './accommodation-services.controller';

@Module({
  providers: [AccommodationServicesService],
  controllers: [AccommodationServicesController],
  exports: [AccommodationServicesService],
})
export class AccommodationServicesModule {}

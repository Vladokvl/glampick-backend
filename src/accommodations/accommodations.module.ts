import { Module } from '@nestjs/common';
import { AccommodationsService } from './accommodations.service';
import { AccommodationsController } from './accommodations.controller';
import { LocationsModule } from '@/locations/locations.module';

@Module({
  imports: [LocationsModule],
  providers: [AccommodationsService],
  controllers: [AccommodationsController],
  exports: [AccommodationsService],
})
export class AccommodationsModule {}

import { Module } from '@nestjs/common';
import { PricingTemplatesService } from './pricing-templates.service';
import { PricingTemplatesController } from './pricing-templates.controller';
import { LocationsModule } from '@/locations/locations.module';

@Module({
  imports: [LocationsModule],
  providers: [PricingTemplatesService],
  controllers: [PricingTemplatesController],
  exports: [PricingTemplatesService],
})
export class PricingTemplatesModule {}

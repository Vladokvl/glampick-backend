import { Module } from '@nestjs/common';
import { SpecialRulesService } from './special-rules.service';
import { SpecialRulesController } from './special-rules.controller';
import { LocationsModule } from '@/locations/locations.module';

@Module({
  imports: [LocationsModule],
  providers: [SpecialRulesService],
  controllers: [SpecialRulesController],
  exports: [SpecialRulesService],
})
export class SpecialRulesModule {}

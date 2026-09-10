import { Module } from '@nestjs/common';
import { SharedAssetsService } from './shared-assets.service';
import { SharedAssetsController } from './shared-assets.controller';
import { LocationsModule } from '@/locations/locations.module';

@Module({
  imports: [LocationsModule],
  providers: [SharedAssetsService],
  controllers: [SharedAssetsController],
  exports: [SharedAssetsService],
})
export class SharedAssetsModule {}

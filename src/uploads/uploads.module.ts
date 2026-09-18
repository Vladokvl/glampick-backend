import { Module } from '@nestjs/common';
import { UploadsController } from './uploads.controller';
import { LocalStorageService } from './services/local-storage.service';
import { STORAGE_SERVICE } from './interfaces/storage.interface';

@Module({
  controllers: [UploadsController],
  providers: [
    {
      provide: STORAGE_SERVICE,
      useClass: LocalStorageService,
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class UploadsModule {}

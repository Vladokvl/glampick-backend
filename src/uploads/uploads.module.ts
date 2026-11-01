import { Module } from '@nestjs/common';
import { UploadsController } from './uploads.controller';
import { S3StorageService } from './services/s3-storage.service';
import { STORAGE_SERVICE } from './interfaces/storage.interface';

@Module({
  controllers: [UploadsController],
  providers: [
    {
      provide: STORAGE_SERVICE,
      useClass: S3StorageService,
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class UploadsModule {}

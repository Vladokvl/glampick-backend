import { Injectable, Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import {
  IStorageService,
  UploadResult,
} from '../interfaces/storage.interface';
import { randomUUID } from 'crypto';
import * as path from 'path';

@Injectable()
export class S3StorageService implements IStorageService {
  private readonly logger = new Logger(S3StorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;

  constructor() {
    const endpoint = process.env.S3_ENDPOINT || 'https://s3.zhovtok.work';
    const region = process.env.S3_REGION || 'us-east-1';
    const accessKeyId = process.env.S3_ACCESS_KEY_ID || (process.env.NODE_ENV === 'production' ? '' : 'minioadmin');
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || (process.env.NODE_ENV === 'production' ? '' : 'admin123admin');

    if (process.env.NODE_ENV === 'production' && (!process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY)) {
      this.logger.error('CRITICAL: S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be configured in production!');
    }

    this.bucketName = process.env.S3_BUCKET_NAME || 'glampick-media';
    this.publicUrl =
      process.env.S3_PUBLIC_URL || `${endpoint}/${this.bucketName}`;

    this.s3Client = new S3Client({
      endpoint,
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      forcePathStyle: true,
    });

    this.logger.log(`Initialized MinIO S3 storage on ${endpoint}, bucket: ${this.bucketName}`);
  }

  async uploadFile(
    file: Express.Multer.File,
    folder: string = 'general',
  ): Promise<UploadResult> {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueName = `${randomUUID()}${ext}`;
    const sanitizedFolder = folder.replace(/^\/+|\/+$/g, '');
    const key = sanitizedFolder ? `${sanitizedFolder}/${uniqueName}` : uniqueName;

    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );

    const fileUrl = `${this.publicUrl}/${key}`;

    return {
      url: fileUrl,
      filename: uniqueName,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  async deleteFile(fileUrlOrKey: string): Promise<boolean> {
    try {
      let key = fileUrlOrKey;
      if (key.includes(this.publicUrl)) {
        key = key.replace(`${this.publicUrl}/`, '');
      } else if (key.startsWith('http')) {
        const urlObj = new URL(key);
        key = urlObj.pathname.replace(`/${this.bucketName}/`, '').replace(/^\//, '');
      }

      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      );

      return true;
    } catch (err: any) {
      this.logger.warn(`Failed to delete object from S3: ${err?.message}`);
      return false;
    }
  }
}

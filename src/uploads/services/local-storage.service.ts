import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { IStorageService, UploadResult } from '../interfaces/storage.interface';

@Injectable()
export class LocalStorageService implements IStorageService {
  private readonly logger = new Logger(LocalStorageService.name);
  private readonly baseUploadDir = path.join(process.cwd(), 'uploads');

  async uploadFile(
    file: Express.Multer.File,
    folder = 'general',
  ): Promise<UploadResult> {
    // Sanitize folder path to prevent path traversal
    const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '');
    const targetDir = path.join(this.baseUploadDir, safeFolder);

    await fs.mkdir(targetDir, { recursive: true });

    const fileExt = path.extname(file.originalname).toLowerCase();
    const uniqueFilename = `${Date.now()}-${randomUUID()}${fileExt}`;
    const targetFilePath = path.join(targetDir, uniqueFilename);

    await fs.writeFile(targetFilePath, file.buffer);

    const relativeUrl = `/uploads/${safeFolder}/${uniqueFilename}`;

    return {
      url: relativeUrl,
      filename: uniqueFilename,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  async deleteFile(fileUrlOrKey: string): Promise<boolean> {
    try {
      // Normalize URL: remove query params and '/uploads/' prefix if present
      const cleanPath = fileUrlOrKey.split('?')[0].replace(/^\/?uploads\//, '');
      const safePath = path.normalize(cleanPath).replace(/^(\.\.[\/\\])+/, '');
      const fullPath = path.join(this.baseUploadDir, safePath);

      // Verify path stays within baseUploadDir
      if (!fullPath.startsWith(this.baseUploadDir)) {
        this.logger.warn(`Attempted path traversal deletion: ${fileUrlOrKey}`);
        return false;
      }

      await fs.unlink(fullPath);
      return true;
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        this.logger.error(`Failed to delete file: ${fileUrlOrKey}`, error);
      }
      return false;
    }
  }
}

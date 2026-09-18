import 'multer';

export interface UploadResult {
  url: string;
  filename: string;
  size: number;
  mimetype: string;
}

export interface IStorageService {
  uploadFile(file: Express.Multer.File, folder?: string): Promise<UploadResult>;
  deleteFile(fileUrlOrKey: string): Promise<boolean>;
}

export const STORAGE_SERVICE = 'STORAGE_SERVICE';

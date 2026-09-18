import { LocalStorageService } from './local-storage.service';
import * as fs from 'fs/promises';
import * as path from 'path';

describe('LocalStorageService', () => {
  let service: LocalStorageService;
  const mockFile: Express.Multer.File = {
    fieldname: 'file',
    originalname: 'test-image.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    size: 1024,
    buffer: Buffer.from('fake-image-bytes'),
    stream: null as any,
    destination: '',
    filename: '',
    path: '',
  };

  beforeEach(() => {
    service = new LocalStorageService();
  });

  afterEach(async () => {
    // Clean up test uploads directory if it exists
    const testDir = path.join(process.cwd(), 'uploads', 'test');
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should upload a file and return valid UploadResult', async () => {
    const result = await service.uploadFile(mockFile, 'test');

    expect(result).toBeDefined();
    expect(result.url).toMatch(/^\/uploads\/test\/\d+-[a-f0-9-]+\.jpg$/);
    expect(result.size).toBe(mockFile.size);
    expect(result.mimetype).toBe('image/jpeg');

    // Verify file actually exists on disk
    const savedPath = path.join(process.cwd(), result.url.replace(/^\//, ''));
    const stats = await fs.stat(savedPath);
    expect(stats.isFile()).toBe(true);

    // Clean up
    await fs.unlink(savedPath);
  });

  it('should sanitize folder names to prevent directory traversal', async () => {
    const result = await service.uploadFile(mockFile, '../../malicious_folder');

    // It should have stripped ../.. and kept only alphanumeric/safe characters
    expect(result.url).toMatch(/^\/uploads\/malicious_folder\//);

    // Clean up
    const savedPath = path.join(process.cwd(), result.url.replace(/^\//, ''));
    await fs.unlink(savedPath);
    await fs.rm(path.join(process.cwd(), 'uploads', 'malicious_folder'), {
      recursive: true,
      force: true,
    });
  });

  it('should delete an existing file and return true', async () => {
    const uploaded = await service.uploadFile(mockFile, 'test');
    const deleteResult = await service.deleteFile(uploaded.url);

    expect(deleteResult).toBe(true);

    // Verify file is gone
    const fullPath = path.join(process.cwd(), uploaded.url.replace(/^\//, ''));
    await expect(fs.stat(fullPath)).rejects.toThrow();
  });

  it('should return false when deleting a non-existent file', async () => {
    const result = await service.deleteFile('/uploads/test/non-existent-file.jpg');
    expect(result).toBe(false);
  });

  it('should reject directory traversal in deleteFile', async () => {
    const result = await service.deleteFile('/uploads/../../../../etc/passwd');
    expect(result).toBe(false);
  });
});

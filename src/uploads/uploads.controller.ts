import {
  Controller,
  Post,
  Delete,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  Query,
  Body,
  UseGuards,
  Inject,
  ParseFilePipeBuilder,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  IStorageService,
  STORAGE_SERVICE,
  UploadResult,
} from './interfaces/storage.interface';
import { UploadQueryDto, DeleteFileDto } from './dto/upload-query.dto';

const imageFileValidator = new ParseFilePipeBuilder()
  .addFileTypeValidator({
    fileType: /(jpg|jpeg|png|webp|gif)$/i,
  })
  .addMaxSizeValidator({
    maxSize: 5 * 1024 * 1024, // 5MB limit
  })
  .build({
    errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
  });

@Controller('uploads')
@UseGuards(AuthGuard, RolesGuard)
@Roles('HOST', 'SUPER_ADMIN')
export class UploadsController {
  constructor(
    @Inject(STORAGE_SERVICE)
    private readonly storageService: IStorageService,
  ) {}

  @Post('image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadSingleImage(
    @UploadedFile(imageFileValidator)
    file: Express.Multer.File,
    @Query() query: UploadQueryDto,
  ): Promise<UploadResult> {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    return this.storageService.uploadFile(file, query.folder);
  }

  @Post('images')
  @UseInterceptors(FilesInterceptor('files', 10))
  async uploadMultipleImages(
    @UploadedFiles()
    files: Express.Multer.File[],
    @Query() query: UploadQueryDto,
  ): Promise<UploadResult[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file is required');
    }

    // Validate each file manually for batch uploads
    for (const file of files) {
      if (!file.mimetype.match(/^image\/(jpeg|png|webp|gif)$/)) {
        throw new BadRequestException(
          `Invalid file type for ${file.originalname}. Only JPG, PNG, WEBP, and GIF are allowed.`,
        );
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new BadRequestException(
          `File ${file.originalname} exceeds the 5MB size limit.`,
        );
      }
    }

    const uploadPromises = files.map((file) =>
      this.storageService.uploadFile(file, query.folder),
    );

    return Promise.all(uploadPromises);
  }

  @Delete()
  async deleteFile(@Body() body: DeleteFileDto): Promise<{ success: boolean }> {
    const success = await this.storageService.deleteFile(body.url);
    return { success };
  }
}

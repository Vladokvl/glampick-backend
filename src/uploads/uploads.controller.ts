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
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Role } from '@/generated/prisma/enums';
import { prisma } from '@/lib/prisma';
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
    maxSize: 15 * 1024 * 1024, // 15MB limit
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
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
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
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: { fileSize: 15 * 1024 * 1024 },
    }),
  )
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
      if (file.size > 15 * 1024 * 1024) {
        throw new BadRequestException(
          `File ${file.originalname} exceeds the 15MB size limit.`,
        );
      }
    }

    const uploadPromises = files.map((file) =>
      this.storageService.uploadFile(file, query.folder),
    );

    return Promise.all(uploadPromises);
  }

  @Delete()
  async deleteFile(
    @CurrentUser() user: { sub: string; role: Role },
    @Body() body: DeleteFileDto,
  ): Promise<{ success: boolean }> {
    if (user?.role !== Role.SUPER_ADMIN) {
      const hostLocations = await prisma.location.findMany({
        where: { ownerId: user.sub },
        select: {
          id: true,
          images: true,
          accommodations: { select: { images: true } },
          services: { select: { images: true } },
        },
      });

      const isOwned = hostLocations.some(
        (loc) =>
          loc.images.includes(body.url) ||
          loc.accommodations.some((acc) => acc.images.includes(body.url)) ||
          loc.services.some((srv) => srv.images.includes(body.url)),
      );

      const matchesLocationOrUser =
        body.url.includes(user.sub) ||
        hostLocations.some((loc) => body.url.includes(loc.id));

      if (!isOwned && !matchesLocationOrUser) {
        throw new ForbiddenException('Ви не маєте прав на видалення цього файлу');
      }
    }

    const success = await this.storageService.deleteFile(body.url);
    return { success };
  }
}

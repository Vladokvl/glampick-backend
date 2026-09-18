import { IsOptional, IsString, Matches } from 'class-validator';

export class UploadQueryDto {
  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'Folder name can only contain alphanumeric characters, hyphens, and underscores',
  })
  folder?: string = 'general';
}

export class DeleteFileDto {
  @IsString()
  url!: string;
}

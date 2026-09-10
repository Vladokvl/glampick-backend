import { PartialType } from '@nestjs/mapped-types';
import { CreateSharedAssetDto } from './create-shared-asset.dto';

export class UpdateSharedAssetDto extends PartialType(CreateSharedAssetDto) {}

import { PartialType } from '@nestjs/mapped-types';
import { LinkServiceDto } from './link-service.dto';

export class UpdateLinkDto extends PartialType(LinkServiceDto) {}

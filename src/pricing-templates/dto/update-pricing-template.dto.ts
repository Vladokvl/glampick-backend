import { PartialType } from '@nestjs/mapped-types';
import { CreatePricingTemplateDto } from './create-pricing-template.dto';

export class UpdatePricingTemplateDto extends PartialType(CreatePricingTemplateDto) {}

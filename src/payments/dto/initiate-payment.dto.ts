import { IsOptional, IsString } from 'class-validator';

export class InitiatePaymentDto {
  @IsOptional()
  @IsString()
  provider?: string = 'mock'; // 'mock' or 'monobank'
}

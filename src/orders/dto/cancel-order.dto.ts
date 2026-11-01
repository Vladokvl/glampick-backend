import { IsString, IsOptional } from 'class-validator';

export class CancelOrderDto {
  @IsString()
  token!: string;

  @IsOptional()
  @IsString()
  cancellationSecret?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

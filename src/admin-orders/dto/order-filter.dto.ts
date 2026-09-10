import { IsOptional, IsEnum } from 'class-validator';
import { OrderStatus, PaymentStatus } from '@/generated/prisma/enums';

export class OrderFilterDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;
}

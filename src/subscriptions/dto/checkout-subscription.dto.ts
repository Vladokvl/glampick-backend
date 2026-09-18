import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { SubscriptionTier } from '@/generated/prisma/enums';

export class CheckoutSubscriptionDto {
  @IsEnum(SubscriptionTier, { message: 'Невірний тариф підписки' })
  tier: SubscriptionTier;

  @IsInt({ message: 'Кількість місяців має бути цілим числом' })
  @Min(1, { message: 'Мінімум 1 місяць' })
  @Max(12, { message: 'Максимум 12 місяців' })
  @IsOptional()
  periodMonths?: number = 1;

  @IsString()
  @IsOptional()
  provider?: string = 'MOCK';
}

import {
  IsString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsNumber,
  IsArray,
  ValidateNested,
  IsBoolean,
  Min,
  Matches,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { BookingType, PaymentType } from '../../generated/prisma/enums';

export class OrderItemServiceDto {
  @IsString()
  serviceId!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Date must be in YYYY-MM-DD format',
  })
  date!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'slotStartTime must be in HH:mm format',
  })
  slotStartTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'slotEndTime must be in HH:mm format',
  })
  slotEndTime?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(30)
  durationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isUnlimitedDay?: boolean = false;

  @IsOptional()
  @IsNumber()
  @Min(1)
  guestCount?: number = 1;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  optionIds?: string[] = [];
}

export class CreateOrderDto {
  @IsString()
  locationId!: string;

  @IsEnum(BookingType)
  bookingType!: BookingType;

  @IsOptional()
  @IsEnum(PaymentType)
  paymentType?: PaymentType = PaymentType.FULL;

  @IsString()
  guestName!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
  @IsEmail()
  guestEmail?: string;

  @IsString()
  guestPhone!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  // Accommodation stay details (optional if booking standalone service)
  @IsOptional()
  @IsString()
  accommodationId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'checkInDate must be in YYYY-MM-DD format',
  })
  checkInDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'checkOutDate must be in YYYY-MM-DD format',
  })
  checkOutDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  guestCount?: number = 1;

  // Add-on or standalone services
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemServiceDto)
  services?: OrderItemServiceDto[] = [];
}

import { IsEmail, IsEnum, IsNotEmpty } from 'class-validator';
import { StaffRole } from '@/generated/prisma/enums';

export class AddStaffDto {
  @IsEmail({}, { message: 'Некоректний формат email' })
  @IsNotEmpty({ message: 'Email обовʼязковий' })
  email!: string;

  @IsEnum(StaffRole, { message: 'Роль має бути MANAGER або CLEANER' })
  @IsNotEmpty({ message: 'Роль обовʼязкова' })
  role!: StaffRole;
}

import { IsNotEmpty, IsString } from 'class-validator';

export class CreateSharedAssetDto {
  @IsString({ message: 'Назва повинна бути рядком' })
  @IsNotEmpty({ message: 'Назва обовʼязкова' })
  name: string;
}

import { IsIn, IsString, MinLength, MaxLength } from 'class-validator';
export class RegisterPushDeviceDto {
  @IsString() @MinLength(20) @MaxLength(4096)
  token!: string;
  @IsIn(['android','ios'])
  platform!: 'android'|'ios';
}

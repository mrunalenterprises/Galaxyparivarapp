import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateVisitorDto {
  @IsString() @MinLength(2) @MaxLength(160)
  visitorName!: string;

  @IsOptional() @Matches(/^[6-9][0-9]{9}$/)
  mobileNumber?: string;

  @IsString() @MinLength(2) @MaxLength(500)
  purpose!: string;

  @IsIn(['guest', 'delivery', 'cab', 'service', 'other'])
  visitorType!: 'guest' | 'delivery' | 'cab' | 'service' | 'other';

  @IsOptional() @IsString() @MaxLength(30)
  vehicleNumber?: string;

  @IsString() @MinLength(1) @MaxLength(30)
  flatId!: string;
}

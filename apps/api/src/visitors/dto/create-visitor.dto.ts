import { IsOptional, IsString, MaxLength, Matches } from 'class-validator';

export class CreateVisitorDto {
  @IsString()
  @MaxLength(120)
  visitorName!: string;

  @IsString()
  @MaxLength(36)
  flatId!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\\+?[0-9]{10,15}$/)
  visitorMobile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  purpose?: string;
}

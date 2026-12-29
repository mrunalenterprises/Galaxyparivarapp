import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecideVisitorDto {
  @IsIn(['approved', 'denied'])
  status!: 'approved' | 'denied';

  @IsOptional() @IsString() @MaxLength(500)
  reviewNote?: string;
}

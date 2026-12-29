import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, IsUUID } from 'class-validator';

export class CreateMemberDto {
  @IsString() @MinLength(2) @MaxLength(100)
  fullName!: string;

  @IsString() @Matches(/^[6-9][0-9]{9}$/)
  mobileNumber!: string;

  @IsOptional() @IsEmail() @MaxLength(254)
  email?: string;

  @IsUUID()
  flatId!: string;

  @IsString() @IsIn(['owner', 'tenant', 'family'])
  relationship!: 'owner' | 'tenant' | 'family';

  @IsOptional() @IsString() @MaxLength(100)
  familyRelation?: string;
}

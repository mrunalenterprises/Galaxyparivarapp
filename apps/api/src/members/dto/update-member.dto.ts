import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class UpdateMemberDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName!: string;

  @IsString()
  @Matches(/^[6-9][0-9]{9}$/)
  mobileNumber!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;
}

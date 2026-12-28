import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
export class CreateMemberDto {
 @IsString() @MaxLength(100) fullName!: string;
 @Matches(/^[6-9][0-9]{9}$/) mobileNumber!: string;
 @IsOptional() @IsEmail() email?: string;
 @IsIn(['owner', 'tenant', 'family']) relationship!: 'owner' | 'tenant' | 'family';
 @IsOptional() @IsString() @MaxLength(100) familyRelation?: string;
}

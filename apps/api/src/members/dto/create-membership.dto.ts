import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateMembershipDto {
  @IsUUID()
  flatId!: string;

  @IsUUID()
  memberId!: string;

  @IsString()
  @IsIn(['owner', 'tenant', 'family'])
  relationship!: 'owner' | 'tenant' | 'family';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  familyRelation?: string;
}

import { IsIn } from 'class-validator';

export class DecideMembershipDto {
  @IsIn(['active', 'rejected'])
  status!: 'active' | 'rejected';
}

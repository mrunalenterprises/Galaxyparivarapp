import { IsUUID } from 'class-validator';

export class LinkMemberAccountDto {
  @IsUUID()
  userId!: string;
}

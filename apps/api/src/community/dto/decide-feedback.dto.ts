import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
export class DecideFeedbackDto {
  @IsIn(['in_progress','resolved','rejected']) status!: 'in_progress'|'resolved'|'rejected';
  @IsOptional() @IsString() @MaxLength(2000) response?: string;
}
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateAnnouncementDto {
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @IsString() @MinLength(3) message!: string;
  @IsOptional() @IsIn(['normal','important','urgent']) priority?: 'normal'|'important'|'urgent';
  @IsOptional() @IsIn(['draft','published']) status?: 'draft'|'published';
}
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateFeedbackDto {
  @IsIn(['complaint','suggestion']) category!: 'complaint'|'suggestion';
  @IsString() @MinLength(3) @MaxLength(160) subject!: string;
  @IsString() @MinLength(5) message!: string;
}
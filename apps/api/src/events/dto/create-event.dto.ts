import { IsIn, IsISO8601, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, Matches } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateEventDto {
  @IsString() @MinLength(2) @MaxLength(160)
  title!: string;

  @IsOptional() @IsString() @MaxLength(5000)
  description?: string;

  @IsString() @IsIn(['pooja', 'festival', 'meeting', 'other'])
  eventType!: 'pooja' | 'festival' | 'meeting' | 'other';

  @IsISO8601({ strict: true })
  eventDate!: string;

  @IsOptional() @Matches(/^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$/)
  startsAt?: string;

  @IsOptional() @Matches(/^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$/)
  endsAt?: string;

  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(10000000)
  contributionPerFlat!: number;

  @IsOptional() @IsString() @IsIn(['all_members', 'optional'])
  participationScope?: 'all_members' | 'optional';
}

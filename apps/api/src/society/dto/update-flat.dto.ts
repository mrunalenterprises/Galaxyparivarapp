import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateFlatDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  flatNumber?: string;

  @IsOptional()
  @IsInt()
  floorNumber?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

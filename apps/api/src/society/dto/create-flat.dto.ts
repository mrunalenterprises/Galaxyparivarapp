import { IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateFlatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  flatNumber!: string;

  @IsOptional()
  @IsInt()
  floorNumber?: number;
}

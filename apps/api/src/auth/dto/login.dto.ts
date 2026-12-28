import { IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @Matches(/^\+?[0-9]{10,15}$/)
  mobileNumber!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}

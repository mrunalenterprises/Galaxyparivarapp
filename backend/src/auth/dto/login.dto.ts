import { Matches, MinLength } from 'class-validator';

export class LoginDto {
  @Matches(/^[6-9][0-9]{9}$/)
  mobileNumber!: string;

  @MinLength(8)
  password!: string;
}

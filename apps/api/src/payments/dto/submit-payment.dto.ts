import { IsIn, IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class SubmitPaymentDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10000000)
  amount!: number;

  @IsString() @IsIn(['upi', 'cash', 'bank_transfer'])
  paymentMethod!: 'upi' | 'cash' | 'bank_transfer';

  @IsOptional() @IsString() @MaxLength(120)
  transactionReference?: string;

  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(2000)
  proofUrl?: string;
}

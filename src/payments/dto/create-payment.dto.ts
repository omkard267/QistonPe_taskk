import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';
import { PaymentMethod } from '@prisma/client';

function normalizeEnum(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export class CreatePaymentDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  purchaseOrderId!: number;

  @Type(() => Date)
  @IsDate()
  paymentDate!: Date;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amountPaid!: number;

  @Transform(({ value }) => normalizeEnum(value))
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsString()
  notes?: string;
}

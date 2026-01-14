import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { VendorStatus } from '@prisma/client';

function normalizeEnum(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export class CreateVendorDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  contactPerson?: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsInt()
  @IsIn([7, 15, 30, 45, 60])
  paymentTermsDays!: number;

  @IsOptional()
  @Transform(({ value }) => normalizeEnum(value))
  @IsEnum(VendorStatus)
  status?: VendorStatus;
}

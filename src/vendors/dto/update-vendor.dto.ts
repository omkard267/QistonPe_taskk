import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
} from 'class-validator';
import { VendorStatus } from '@prisma/client';

function normalizeEnum(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export class UpdateVendorDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  contactPerson?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsInt()
  @IsIn([7, 15, 30, 45, 60])
  paymentTermsDays?: number;

  @IsOptional()
  @Transform(({ value }) => normalizeEnum(value))
  @IsEnum(VendorStatus)
  status?: VendorStatus;
}

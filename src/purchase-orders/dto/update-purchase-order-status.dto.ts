import { Transform } from 'class-transformer';
import { IsEnum } from 'class-validator';
import { PurchaseOrderStatus } from '@prisma/client';

function normalizeEnum(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export class UpdatePurchaseOrderStatusDto {
  @Transform(({ value }) => normalizeEnum(value))
  @IsEnum(PurchaseOrderStatus)
  status!: PurchaseOrderStatus;
}

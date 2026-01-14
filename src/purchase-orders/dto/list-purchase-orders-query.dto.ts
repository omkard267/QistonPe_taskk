import { Type, Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsPositive } from 'class-validator';
import { PurchaseOrderStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

function normalizeEnum(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export class ListPurchaseOrdersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  vendorId?: number;

  @IsOptional()
  @Transform(({ value }) => normalizeEnum(value))
  @IsEnum(PurchaseOrderStatus)
  status?: PurchaseOrderStatus;
}

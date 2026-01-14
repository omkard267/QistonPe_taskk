import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

function toNumber(value: unknown): number {
  if (value instanceof Prisma.Decimal) {
    return value.toNumber();
  }
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    const num = Number(value);
    return Number.isFinite(num) ? num : 0;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  return 0;
}

type VendorOutstandingRow = {
  vendorId: number;
  vendorName: string;
  totalPurchaseOrderAmount: unknown;
  totalPayments: unknown;
  outstanding: unknown;
};

type PaymentAgingRow = {
  bucket0_30: unknown;
  bucket31_60: unknown;
  bucket61_90: unknown;
  bucket90_plus: unknown;
};

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async vendorOutstanding() {
    const rows = await this.prisma.$queryRaw<VendorOutstandingRow[]>`
      SELECT
        v.id AS "vendorId",
        v.name AS "vendorName",
        COALESCE(po.total_amount, 0) AS "totalPurchaseOrderAmount",
        COALESCE(pay.total_paid, 0) AS "totalPayments",
        COALESCE(po.total_amount, 0) - COALESCE(pay.total_paid, 0) AS "outstanding"
      FROM vendors v
      LEFT JOIN (
        SELECT
          vendor_id,
          SUM(total_amount) AS total_amount
        FROM purchase_orders
        WHERE status <> 'DRAFT'::"PurchaseOrderStatus"
        GROUP BY vendor_id
      ) po ON po.vendor_id = v.id
      LEFT JOIN (
        SELECT
          po2.vendor_id AS vendor_id,
          SUM(p.amount_paid) AS total_paid
        FROM payments p
        JOIN purchase_orders po2 ON po2.id = p.purchase_order_id
        WHERE p.voided_at IS NULL
          AND po2.status <> 'DRAFT'::"PurchaseOrderStatus"
        GROUP BY po2.vendor_id
      ) pay ON pay.vendor_id = v.id
      ORDER BY "outstanding" DESC, v.id ASC;
    `;

    return {
      data: rows.map((r) => {
        const totalPurchaseOrderAmount = toNumber(r.totalPurchaseOrderAmount);
        const totalPayments = toNumber(r.totalPayments);
        const outstanding = toNumber(r.outstanding);

        return {
          vendorId: r.vendorId,
          vendorName: r.vendorName,
          totalPurchaseOrderAmount,
          totalPayments,
          outstanding,
        };
      }),
    };
  }

  async paymentAging() {
    const rows = await this.prisma.$queryRaw<PaymentAgingRow[]>`
      SELECT
        COALESCE(SUM(CASE WHEN days_overdue BETWEEN 0 AND 30 THEN outstanding ELSE 0 END), 0) AS "bucket0_30",
        COALESCE(SUM(CASE WHEN days_overdue BETWEEN 31 AND 60 THEN outstanding ELSE 0 END), 0) AS "bucket31_60",
        COALESCE(SUM(CASE WHEN days_overdue BETWEEN 61 AND 90 THEN outstanding ELSE 0 END), 0) AS "bucket61_90",
        COALESCE(SUM(CASE WHEN days_overdue > 90 THEN outstanding ELSE 0 END), 0) AS "bucket90_plus"
      FROM (
        SELECT
          (po.total_amount - COALESCE(SUM(p.amount_paid), 0)) AS outstanding,
          (CURRENT_DATE - po.due_date::date) AS days_overdue
        FROM purchase_orders po
        LEFT JOIN payments p
          ON p.purchase_order_id = po.id
          AND p.voided_at IS NULL
        WHERE po.status <> 'DRAFT'::"PurchaseOrderStatus"
        GROUP BY po.id, po.total_amount, po.due_date
        HAVING (po.total_amount - COALESCE(SUM(p.amount_paid), 0)) > 0
          AND po.due_date::date < CURRENT_DATE
      ) t;
    `;

    const row = rows[0] ?? {
      bucket0_30: 0,
      bucket31_60: 0,
      bucket61_90: 0,
      bucket90_plus: 0,
    };

    return {
      asOf: new Date().toISOString(),
      buckets: {
        '0_30': toNumber(row.bucket0_30),
        '31_60': toNumber(row.bucket31_60),
        '61_90': toNumber(row.bucket61_90),
        '90_plus': toNumber(row.bucket90_plus),
      },
    };
  }
}

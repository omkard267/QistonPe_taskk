import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PurchaseOrderStatus, VendorStatus } from '@prisma/client';
import { NumberSequenceService } from '../common/services/number-sequence.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { ListPurchaseOrdersQueryDto } from './dto/list-purchase-orders-query.dto';

function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numberSequenceService: NumberSequenceService,
  ) {}

  async create(dto: CreatePurchaseOrderDto) {
    return this.prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: dto.vendorId } });
      if (!vendor) {
        throw new NotFoundException('Vendor not found');
      }
      if (vendor.status !== VendorStatus.ACTIVE) {
        throw new BadRequestException(
          'Cannot create purchase order for inactive vendor',
        );
      }

      const computedItems = dto.items.map((item) => {
        const unitPrice = new Prisma.Decimal(item.unitPrice);
        const lineTotal = unitPrice.mul(item.quantity);

        return {
          description: item.description,
          quantity: item.quantity,
          unitPrice,
          lineTotal,
        };
      });

      const totalAmount = computedItems.reduce(
        (sum, item) => sum.add(item.lineTotal),
        new Prisma.Decimal(0),
      );

      const dueDate = addDays(dto.poDate, vendor.paymentTermsDays);

      const poNumber = await this.numberSequenceService.nextPurchaseOrderNumber(
        dto.poDate,
        tx,
      );

      return tx.purchaseOrder.create({
        data: {
          poNumber,
          vendorId: vendor.id,
          poDate: dto.poDate,
          dueDate,
          totalAmount,
          status: PurchaseOrderStatus.DRAFT,
          items: {
            create: computedItems,
          },
        },
        include: {
          vendor: true,
          items: true,
        },
      });
    });
  }

  async findAll(query: ListPurchaseOrdersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PurchaseOrderWhereInput = {
      ...(query.vendorId ? { vendorId: query.vendorId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };

    const [total, data] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.count({ where }),
      this.prisma.purchaseOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          vendor: true,
        },
      }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
      },
    };
  }

  async findOneWithPayments(id: number) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        vendor: true,
        items: true,
        payments: {
          orderBy: { paymentDate: 'asc' },
        },
      },
    });

    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }

    const totalPaid = po.payments
      .filter((p) => !p.voidedAt)
      .reduce((sum, p) => sum + Number(p.amountPaid), 0);

    const totalAmount = Number(po.totalAmount);
    const outstanding = Number((totalAmount - totalPaid).toFixed(2));

    return {
      ...po,
      paymentSummary: {
        totalPaid,
        outstanding,
      },
    };
  }

  async updateStatus(id: number, status: PurchaseOrderStatus) {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }

    if (status === po.status) {
      return po;
    }

    if (po.status === PurchaseOrderStatus.DRAFT) {
      if (status !== PurchaseOrderStatus.APPROVED) {
        throw new BadRequestException('Invalid status transition');
      }

      return this.prisma.purchaseOrder.update({
        where: { id },
        data: { status },
      });
    }

    throw new BadRequestException('Invalid status transition');
  }
}

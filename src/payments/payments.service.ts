import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PurchaseOrderStatus } from '@prisma/client';
import { NumberSequenceService } from '../common/services/number-sequence.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { ListPaymentsQueryDto } from './dto/list-payments-query.dto';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numberSequenceService: NumberSequenceService,
  ) {}

  private async recalculatePurchaseOrderStatus(
    tx: Prisma.TransactionClient,
    purchaseOrderId: number,
  ) {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: purchaseOrderId },
      select: { id: true, totalAmount: true, status: true },
    });

    if (!po) {
      throw new NotFoundException('Purchase order not found');
    }

    if (po.status === PurchaseOrderStatus.DRAFT) {
      return po;
    }

    const paymentAgg = await tx.payment.aggregate({
      where: {
        purchaseOrderId,
        voidedAt: null,
      },
      _sum: { amountPaid: true },
    });

    const totalPaid = paymentAgg._sum.amountPaid ?? new Prisma.Decimal(0);

    let newStatus: PurchaseOrderStatus;

    if (totalPaid.equals(0)) {
      newStatus = PurchaseOrderStatus.APPROVED;
    } else if (totalPaid.greaterThanOrEqualTo(po.totalAmount)) {
      newStatus = PurchaseOrderStatus.FULLY_PAID;
    } else {
      newStatus = PurchaseOrderStatus.PARTIALLY_PAID;
    }

    if (newStatus === po.status) {
      return po;
    }

    return tx.purchaseOrder.update({
      where: { id: purchaseOrderId },
      data: { status: newStatus },
    });
  }

  async create(dto: CreatePaymentDto) {
    return this.prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findUnique({
        where: { id: dto.purchaseOrderId },
        select: { id: true, totalAmount: true, status: true },
      });

      if (!po) {
        throw new NotFoundException('Purchase order not found');
      }

      if (po.status === PurchaseOrderStatus.DRAFT) {
        throw new BadRequestException(
          'Cannot record payment for a draft purchase order',
        );
      }

      if (po.status === PurchaseOrderStatus.FULLY_PAID) {
        throw new BadRequestException('Purchase order is already fully paid');
      }

      const paymentAgg = await tx.payment.aggregate({
        where: {
          purchaseOrderId: po.id,
          voidedAt: null,
        },
        _sum: { amountPaid: true },
      });

      const totalPaid = paymentAgg._sum.amountPaid ?? new Prisma.Decimal(0);
      const outstanding = po.totalAmount.sub(totalPaid);

      const amountPaid = new Prisma.Decimal(dto.amountPaid.toString());

      if (amountPaid.greaterThan(outstanding)) {
        throw new BadRequestException(
          'Payment amount cannot exceed purchase order outstanding amount',
        );
      }

      const referenceNumber =
        await this.numberSequenceService.nextPaymentReferenceNumber(
          dto.paymentDate,
          tx,
        );

      const payment = await tx.payment.create({
        data: {
          referenceNumber,
          purchaseOrderId: po.id,
          paymentDate: dto.paymentDate,
          amountPaid,
          paymentMethod: dto.paymentMethod,
          notes: dto.notes,
        },
      });

      await this.recalculatePurchaseOrderStatus(tx, po.id);

      return payment;
    });
  }

  async findAll(query: ListPaymentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {
      ...(query.purchaseOrderId ? { purchaseOrderId: query.purchaseOrderId } : {}),
    };

    const [total, data] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          purchaseOrder: {
            include: {
              vendor: true,
            },
          },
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

  async findOne(id: number) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        purchaseOrder: {
          include: {
            vendor: true,
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }

  async void(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id },
        select: { id: true, purchaseOrderId: true, voidedAt: true },
      });

      if (!payment) {
        throw new NotFoundException('Payment not found');
      }

      if (payment.voidedAt) {
        throw new BadRequestException('Payment is already voided');
      }

      const updated = await tx.payment.update({
        where: { id },
        data: { voidedAt: new Date() },
      });

      await this.recalculatePurchaseOrderStatus(tx, payment.purchaseOrderId);

      return updated;
    });
  }
}

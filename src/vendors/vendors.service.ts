import { Injectable, NotFoundException } from '@nestjs/common';
import { PurchaseOrderStatus, VendorStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';

@Injectable()
export class VendorsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateVendorDto) {
    return this.prisma.vendor.create({
      data: {
        name: dto.name,
        contactPerson: dto.contactPerson,
        email: dto.email,
        phone: dto.phone,
        paymentTermsDays: dto.paymentTermsDays,
        status: dto.status ?? VendorStatus.ACTIVE,
      },
    });
  }

  async findAll(pagination: PaginationQueryDto) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;
    const skip = (page - 1) * limit;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.vendor.count(),
      this.prisma.vendor.findMany({
        skip,
        take: limit,
        orderBy: { id: 'asc' },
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

  async findOneWithSummary(id: number) {
    const vendor = await this.prisma.vendor.findUnique({ where: { id } });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    const [poAgg, payAgg] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.aggregate({
        where: {
          vendorId: id,
          status: {
            not: PurchaseOrderStatus.DRAFT,
          },
        },
        _count: { id: true },
        _sum: { totalAmount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          voidedAt: null,
          purchaseOrder: {
            vendorId: id,
            status: {
              not: PurchaseOrderStatus.DRAFT,
            },
          },
        },
        _count: { id: true },
        _sum: { amountPaid: true },
      }),
    ]);

    const totalPurchaseOrderAmount = Number(poAgg._sum.totalAmount ?? 0);
    const totalPayments = Number(payAgg._sum.amountPaid ?? 0);
    const totalOutstanding = Number(
      (totalPurchaseOrderAmount - totalPayments).toFixed(2),
    );

    return {
      ...vendor,
      paymentSummary: {
        purchaseOrderCount: poAgg._count.id,
        paymentCount: payAgg._count.id,
        totalPurchaseOrderAmount,
        totalPayments,
        totalOutstanding,
      },
    };
  }

  async update(id: number, dto: UpdateVendorDto) {
    const vendor = await this.prisma.vendor.findUnique({ where: { id } });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    return this.prisma.vendor.update({
      where: { id },
      data: {
        name: dto.name,
        contactPerson: dto.contactPerson,
        email: dto.email,
        phone: dto.phone,
        paymentTermsDays: dto.paymentTermsDays,
        status: dto.status,
      },
    });
  }
}

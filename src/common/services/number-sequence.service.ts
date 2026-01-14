import { Injectable } from '@nestjs/common';
import { NumberSequenceType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type PrismaClientLike = PrismaService | Prisma.TransactionClient;

@Injectable()
export class NumberSequenceService {
  constructor(private readonly prisma: PrismaService) {}

  private dateKey(date: Date): string {
    return date.toISOString().slice(0, 10).replace(/-/g, '');
  }

  private async nextValue(
    client: PrismaClientLike,
    type: NumberSequenceType,
    dateKey: string,
  ): Promise<number> {
    const seq = await client.numberSequence.upsert({
      where: {
        type_date: {
          type,
          date: dateKey,
        },
      },
      create: {
        type,
        date: dateKey,
        value: 1,
      },
      update: {
        value: {
          increment: 1,
        },
      },
    });

    return seq.value;
  }

  async nextPurchaseOrderNumber(
    poDate: Date,
    client: PrismaClientLike = this.prisma,
  ): Promise<string> {
    const key = this.dateKey(poDate);
    const value = await this.nextValue(client, NumberSequenceType.PO, key);
    return `PO-${key}-${String(value).padStart(3, '0')}`;
  }

  async nextPaymentReferenceNumber(
    paymentDate: Date,
    client: PrismaClientLike = this.prisma,
  ): Promise<string> {
    const key = this.dateKey(paymentDate);
    const value = await this.nextValue(client, NumberSequenceType.PAY, key);
    return `PAY-${key}-${String(value).padStart(3, '0')}`;
  }
}

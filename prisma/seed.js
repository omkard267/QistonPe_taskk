const {
  PrismaClient,
  NumberSequenceType,
  PurchaseOrderStatus,
  PaymentMethod,
  VendorStatus,
} = require('@prisma/client');

const prisma = new PrismaClient();

function formatYYYYMMDD(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

async function nextSequence(client, type, date) {
  const dateKey = formatYYYYMMDD(date);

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

async function nextPoNumber(client, poDate) {
  const dateKey = formatYYYYMMDD(poDate);
  const value = await nextSequence(client, NumberSequenceType.PO, poDate);
  return `PO-${dateKey}-${String(value).padStart(3, '0')}`;
}

async function nextPayRef(client, paymentDate) {
  const dateKey = formatYYYYMMDD(paymentDate);
  const value = await nextSequence(client, NumberSequenceType.PAY, paymentDate);
  return `PAY-${dateKey}-${String(value).padStart(3, '0')}`;
}

function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

async function main() {
  await prisma.payment.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.numberSequence.deleteMany();

  const vendors = await prisma.vendor.createMany({
    data: [
      {
        name: 'Alpha Traders',
        contactPerson: 'Amit Shah',
        email: 'alpha@example.com',
        phone: '9000000001',
        paymentTermsDays: 30,
        status: VendorStatus.ACTIVE,
      },
      {
        name: 'Beta Supplies',
        contactPerson: 'Bhavna Patel',
        email: 'beta@example.com',
        phone: '9000000002',
        paymentTermsDays: 15,
        status: VendorStatus.ACTIVE,
      },
      {
        name: 'Gamma Components',
        contactPerson: 'Gaurav Singh',
        email: 'gamma@example.com',
        phone: '9000000003',
        paymentTermsDays: 45,
        status: VendorStatus.ACTIVE,
      },
      {
        name: 'Delta Industrial',
        contactPerson: 'Divya Nair',
        email: 'delta@example.com',
        phone: '9000000004',
        paymentTermsDays: 60,
        status: VendorStatus.ACTIVE,
      },
      {
        name: 'Epsilon Services',
        contactPerson: 'Eshan Verma',
        email: 'epsilon@example.com',
        phone: '9000000005',
        paymentTermsDays: 7,
        status: VendorStatus.INACTIVE,
      },
    ],
  });

  if (vendors.count !== 5) {
    throw new Error('Failed to create vendors');
  }

  const vendorRows = await prisma.vendor.findMany({ orderBy: { id: 'asc' } });

  const createdPurchaseOrders = [];

  for (let i = 0; i < 15; i += 1) {
    const vendor = vendorRows[i % vendorRows.length];

    const poDate = addDays(new Date(), -(20 + i));
    const dueDate = addDays(poDate, vendor.paymentTermsDays);

    const items = [
      {
        description: `Item A-${i + 1}`,
        quantity: 2 + (i % 3),
        unitPrice: 250 + i * 10,
      },
      {
        description: `Item B-${i + 1}`,
        quantity: 1 + (i % 2),
        unitPrice: 150 + i * 5,
      },
    ];

    const computedItems = items.map((it) => {
      const lineTotal = Number(it.quantity) * Number(it.unitPrice);
      return {
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal,
      };
    });

    const totalAmount = computedItems.reduce((sum, it) => sum + it.lineTotal, 0);

    const poNumber = await nextPoNumber(prisma, poDate);

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        vendorId: vendor.id,
        poDate,
        dueDate,
        totalAmount,
        status: i < 3 ? PurchaseOrderStatus.DRAFT : PurchaseOrderStatus.APPROVED,
        items: {
          create: computedItems,
        },
      },
    });

    createdPurchaseOrders.push(po);
  }

  const payablePos = createdPurchaseOrders.filter(
    (po) => po.status === PurchaseOrderStatus.APPROVED,
  );

  const paymentPlan = [
    { poIndex: 0, payments: [0.5] },
    { poIndex: 1, payments: [1.0] },
    { poIndex: 2, payments: [0.3] },
    { poIndex: 3, payments: [0.25] },
    { poIndex: 4, payments: [1.0] },
    { poIndex: 5, payments: [0.4] },
    { poIndex: 6, payments: [1.0] },
    { poIndex: 7, payments: [0.6, 0.4] },
  ];

  let createdPayments = 0;

  for (const plan of paymentPlan) {
    const po = payablePos[plan.poIndex];
    if (!po) continue;

    let paidTotal = 0;

    for (let i = 0; i < plan.payments.length; i += 1) {
      const ratio = plan.payments[i];
      const amount = Math.round(Number(po.totalAmount) * ratio * 100) / 100;

      const paymentDate = addDays(new Date(), -(10 + createdPayments));
      const ref = await nextPayRef(prisma, paymentDate);

      await prisma.payment.create({
        data: {
          referenceNumber: ref,
          purchaseOrderId: po.id,
          paymentDate,
          amountPaid: amount,
          paymentMethod: PaymentMethod.NEFT,
          notes: 'Seed payment',
        },
      });

      paidTotal += amount;
      createdPayments += 1;
    }

    const newStatus =
      Math.round(paidTotal * 100) / 100 >= Number(po.totalAmount)
        ? PurchaseOrderStatus.FULLY_PAID
        : PurchaseOrderStatus.PARTIALLY_PAID;

    await prisma.purchaseOrder.update({
      where: { id: po.id },
      data: { status: newStatus },
    });
  }

  if (createdPayments !== 9) {
    throw new Error(`Expected 9 payments, created ${createdPayments}`);
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    await prisma.$disconnect();
    throw e;
  });

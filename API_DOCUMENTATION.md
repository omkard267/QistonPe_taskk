# API Documentation

Base URL: `http://localhost:3000`

## Conventions

- All request/response bodies are JSON.
- Validation errors return `400` via NestJS `ValidationPipe`.
- Prisma errors are mapped by a global exception filter:
  - Duplicate unique field -> `409`
  - Missing record -> `404`
  - Invalid foreign key -> `400`

## Vendor APIs

### Create Vendor

`POST /vendors`

Request body:

```json
{
  "name": "Alpha Traders",
  "contactPerson": "Amit Shah",
  "email": "alpha@example.com",
  "phone": "9000000001",
  "paymentTermsDays": 30,
  "status": "ACTIVE"
}
```

Notes:

- `name` and `email` must be unique.
- `paymentTermsDays` allowed values: `7, 15, 30, 45, 60`.
- `status` optional; defaults to `ACTIVE`.

### List Vendors (Paginated)

`GET /vendors?page=1&limit=20`

Response:

```json
{
  "data": [
    {
      "id": 1,
      "name": "Alpha Traders",
      "contactPerson": "Amit Shah",
      "email": "alpha@example.com",
      "phone": "9000000001",
      "paymentTermsDays": 30,
      "status": "ACTIVE",
      "createdAt": "2026-01-13T10:00:00.000Z",
      "updatedAt": "2026-01-13T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 5
  }
}
```

### Get Vendor by ID (with Summary)

`GET /vendors/:id`

Response includes `paymentSummary`.

Important:

- Draft purchase orders are excluded from the summary.

### Update Vendor

`PUT /vendors/:id`

Request body (all optional):

```json
{
  "phone": "9000000099",
  "status": "INACTIVE"
}
```

## Purchase Order APIs

### Create Purchase Order

`POST /purchase-orders`

Request body:

```json
{
  "vendorId": 1,
  "poDate": "2026-01-10T00:00:00.000Z",
  "items": [
    {
      "description": "Steel rods",
      "quantity": 10,
      "unitPrice": 250.5
    },
    {
      "description": "Fasteners",
      "quantity": 5,
      "unitPrice": 100
    }
  ]
}
```

Behavior:

- Creates PO with status `DRAFT`.
- Generates `poNumber` (format: `PO-YYYYMMDD-XXX`).
- Computes `lineTotal` and `totalAmount`.
- Computes `dueDate` using vendor `paymentTermsDays`.
- Cannot create PO for an inactive vendor.

### List Purchase Orders (Paginated + Filters)

`GET /purchase-orders?page=1&limit=20&vendorId=1&status=APPROVED`

### Get Purchase Order by ID (with items + payments)

`GET /purchase-orders/:id`

Response includes:

- `items`
- `payments`
- `paymentSummary.totalPaid`
- `paymentSummary.outstanding`

### Update Purchase Order Status

`PATCH /purchase-orders/:id/status`

Request body:

```json
{
  "status": "APPROVED"
}
```

Rules:

- Only allows transition `DRAFT -> APPROVED`.

## Payment APIs

### Record Payment

`POST /payments`

Request body:

```json
{
  "purchaseOrderId": 1,
  "paymentDate": "2026-01-12T00:00:00.000Z",
  "amountPaid": 500,
  "paymentMethod": "NEFT",
  "notes": "Partial payment"
}
```

Rules:

- Cannot record payment for a `DRAFT` PO.
- Cannot record payment for a `FULLY_PAID` PO.
- Cannot overpay beyond outstanding.
- Generates `referenceNumber` (format: `PAY-YYYYMMDD-XXX`).
- Recalculates PO status after payment:
  - `APPROVED` -> `PARTIALLY_PAID`/`FULLY_PAID`

### List Payments (Paginated + Filter)

`GET /payments?page=1&limit=20&purchaseOrderId=1`

### Get Payment by ID

`GET /payments/:id`

### Void Payment

`DELETE /payments/:id`

Behavior:

- Sets `voidedAt` timestamp.
- Recalculates purchase order status.

## Analytics APIs

### Vendor Outstanding

`GET /analytics/vendor-outstanding`

Returns each vendor’s:

- `totalPurchaseOrderAmount` (excluding `DRAFT`)
- `totalPayments` (excluding voided payments)
- `outstanding`

### Payment Aging

`GET /analytics/payment-aging`

Returns overdue outstanding bucket totals as of now:

- `0_30`
- `31_60`
- `61_90`
- `90_plus`

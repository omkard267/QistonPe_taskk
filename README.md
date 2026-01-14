# MSME Vendor Payment Tracking System (Backend)

NestJS + Prisma + PostgreSQL backend API for tracking vendors, purchase orders, payments, and analytics.

## Tech Stack

- NestJS (TypeScript)
- Prisma ORM
- PostgreSQL

## Features

- Vendor management (unique name/email, active/inactive)
- Purchase orders
  - Auto-generated PO numbers
  - Line item totals + PO total
  - Due date auto-calculated from vendor payment terms
  - Status workflow: `DRAFT -> APPROVED -> PARTIALLY_PAID/FULLY_PAID`
- Payments
  - Auto-generated payment reference numbers
  - Prevent overpayment
  - Voiding payments (soft delete)
  - Transactional PO status recalculation
- Analytics
  - Vendor outstanding balances
  - Payment aging (overdue buckets)

## Setup (Local)

### Prerequisites

- Node.js
- PostgreSQL

### Environment

Create a `.env` file using `.env.example`.

```bash
cp .env.example .env
```

### Install

```bash
npm install
```

### Prisma

```bash
npm run prisma:generate
npm run prisma:migrate:dev
npm run prisma:seed
```

### Run

```bash
npm run start:dev
```

API will be available at `http://localhost:3000` (or `PORT` from `.env`).

## Documentation

- `API_DOCUMENTATION.md`
- `postman_collection.json`
- `DATABASE_CREDENTIALS.md`

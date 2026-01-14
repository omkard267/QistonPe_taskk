# Database credentials (for testing)

This project uses PostgreSQL via Prisma.

## Local DB (recommended)

1. Create a PostgreSQL database (example name: `qistonpe`).
2. Update `DATABASE_URL` in `.env` (copy from `.env.example`).

Example `.env`:

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/qistonpe"
PORT=3000
```

- `postgres:postgres` above is an example username/password.
- If your local Postgres uses a different user/password/port, update accordingly.

## Commands

```bash
npm run prisma:generate
npm run prisma:migrate:dev
npm run prisma:seed
```

## If you want to share DB access with the evaluator

Do NOT upload real production credentials.

Instead, provide either:

- A temporary hosted Postgres URL (Render/Railway/Supabase) with limited permissions, or
- Ask the evaluator to run locally using the `.env.example` format above.

If you create a hosted database, the only thing needed for testing is the full connection string:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DBNAME?sslmode=require"
```

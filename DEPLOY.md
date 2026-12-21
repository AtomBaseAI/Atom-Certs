# Deploying Atom Certs to Production

Stack: **Next.js 16 (App Router) + PostgreSQL (Neon) + Prisma migrations/seed**.
Runtime data access uses `postgres.js` (`src/lib/db.ts`) with prepared statements
disabled for PgBouncer compatibility; Prisma owns the schema lifecycle.

## 1. Environment

Copy `.env.example` to **`.env`** (Prisma CLI) **and** `.env.local` (Next.js runtime)
and fill in the values:

| Variable | Used by | Notes |
| --- | --- | --- |
| `DATABASE_URL` | app runtime, `prisma db seed`, `prisma studio` | Neon **pooler** endpoint (port 5432, `sslmode=require`) |
| `DIRECT_DATABASE_URL` | `prisma migrate deploy` / `db push` | Neon **direct** endpoint (no `-pooler` in host) — advisory locks fail behind PgBouncer |
| `SESSION_SECRET` | session cookies | 32+ random bytes hex |
| `DEMO_SEED` | boot seed | `1` to also seed 68 demo certificates (dev only by default) |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | seed | overrides the default super-admin bootstrap |

Generate a session secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 2. Database (one-time per environment)

```bash
npm ci
npm run db:migrate:deploy   # applies prisma/migrations (creates all tables, indexes, CHECKs)
npm run db:seed             # super admin + organization setting + ALL 13 templates (idempotent)
npm run db:migrate:status   # sanity check
```

The seed is safe to re-run: it upserts by email/name and never duplicates
templates or certificates. Demo certificates are **not** seeded in production.

As a safety net, the app also applies `src/lib/schema.sql` idempotently
(`CREATE ... IF NOT EXISTS`) on first request, so a fresh database self-heals
even without step 2 — but prefer the Prisma path so migrations stay tracked.

## 3. Build & run (bare Node)

```bash
npm run build      # type-checks, lints, emits .next (+ .next/standalone)
npm start          # next start, port 3000
```

## 3b. Build & run (Docker)

```bash
docker build -t atom-certs .
docker run -p 3000:3000 --env-file .env atom-certs
```

The image is multi-stage (non-root, healthcheck on `/`), ships the standalone
server bundle plus `prisma/` so you can run
`docker run ... npx prisma migrate deploy` against the same image.

## 4. Deploy checklist

- [ ] `npm run build` passes (includes ESLint + `tsc`)
- [ ] `npm run db:migrate:deploy` reports *"Database schema is up to date"*
- [ ] `npm run db:seed` reports `13 templates` and no duplicates on second run
- [ ] App responds `200` on `/` and `/api/templates` (with session)
- [ ] Verify flow works: open a certificate's public URL, QR scans resolve
- [ ] `SESSION_SECRET` is unique per environment and never committed

## 5. Conventions

- **Schema changes**: edit `prisma/schema.prisma` → `npx prisma migrate dev`
  (dev) → commit `prisma/migrations/` → `npm run db:migrate:deploy` (prod).
  Keep `src/lib/schema.sql` in sync (it is the boot-time safety net).
- **Templates**: canonical seed data lives in `src/lib/seed-templates.json`
  (13 templates). Both `src/lib/db.ts` (fresh-DB boot seed) and
  `prisma/seed.mjs` consume it — edit the JSON, not the scripts.
- Prisma cannot express CHECK constraints, the partial certificate-expiry index
  or the functional `lower(email)` unique index — they live in
  `prisma/migrations/0_init` and `src/lib/schema.sql`. A `migrate diff` will
  report them as drift; never let a generated migration drop them.

## 6. Local development

```bash
npm run dev          # next dev on :3000
npm run db:studio    # Prisma Studio against DATABASE_URL
```

The sandbox watchdog (`scripts/atom-watchdog.sh`) probes Neon on boot: if
egress to Neon is available the app runs against the user's Neon database,
otherwise it transparently falls back to a local embedded Postgres
(`scripts/pg-local.mjs`) and switches back automatically.

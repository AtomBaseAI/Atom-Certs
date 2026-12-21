# Atom Certs — Certificate Issuing Platform

A full-stack Next.js application for designing, issuing, verifying and revoking
digital certificates. Built with Next.js 16 (App Router), React 19, Tailwind v4,
PostgreSQL on Neon (postgres.js runtime + **Prisma** migrations/seed), pdf-lib,
JSZip and Recharts. See [DEPLOY.md](./DEPLOY.md) for production deployment.

## Admin credentials

| | |
|---|---|
| **Email** | `superadmin@atomcode.dev` |
| **Password** | `Mr@1811321` |

No public user accounts — the home page is a public verification portal, the
dashboard is admin-only. Change the password in **Dashboard → Settings**.

## Features

- **Public verification** (`/`) — enter a certificate ID to validate it instantly;
  QR codes on certificates deep-link to `/?id=<CODE>`. No header/footer by design.
- **Admin login** — popup modal on the home page, brute-force protected.
- **Dashboard** — stat cards, issuance area chart, status donut, per-template bars,
  recent certificates and an audit trail. Icon left sidebar (settings/theme/logout at
  the bottom), no top bar.
- **Template designer** — full-screen Canva-style editor: A4 portrait/landscape,
  drag-and-drop elements (text, shapes, divider, images, verification QR),
  dynamic merge fields (`{{name}}`, `{{course}}`, `{{certId}}`, `{{issuedAt}}`,
  `{{expiresAt}}`, `{{organization}}`, `{{email}}`), solid/gradient/image
  backgrounds, alignment + snapping guides, layers, undo/redo, zoom, keyboard
  shortcuts (Ctrl+Z/Y/D, arrows, Del).
- **Issuing** — single issue with live preview, or bulk via CSV upload
  (`name,email,course,expiresAt` — `expiresAt` empty = permanent). Per-certificate
  and permanent/time-limited validity. ZIP download (one PDF per certificate +
  manifest CSV) for any selection or batch.
- **Data table** — search, status/template/sort filters, pagination, row preview,
  PDF download, revoke (with reason shown publicly) / restore, delete.
- **Analysis** — issuance vs revocation over 7/30/90/365-day ranges, cumulative
  growth, template performance, status mix, KPI cards.
- **Theming** — light/dark/system with `#7700ff` brand, 2px radii, layered shadows.

## Security

- bcrypt password hashing; HMAC-signed httpOnly session cookie (12 h)
- Login rate limiting: 10/IP per 5 min, 8/account per 15 min, plus DB-backed
  account lockout (8 consecutive failures → 15 min lock)
- Cross-site mutation blocking (Sec-Fetch-Site), security headers, zod input
  validation on every API route, session-gated `/dashboard` + APIs,
  timing-equalized login responses, audit logging

## Scripts

```bash
npm run dev                 # dev server on :3000
npm run build               # production build (includes type-check + lint)
npm start                   # run the production build
npm run db:migrate:deploy   # apply Prisma migrations (creates schema)
npm run db:seed             # admin + org setting + ALL 13 templates (idempotent)
npm run db:migrate:status   # migration status
npm run db:studio           # Prisma Studio GUI
```

Data lives in PostgreSQL (Neon). On a fresh database the app boot-seeds the same
set as `db:seed` (admin, organization setting, 13 templates); the 68 demo
certificates are seeded in dev only (or with `DEMO_SEED=1`) and can be removed
from **Settings → Data** without touching real ones.

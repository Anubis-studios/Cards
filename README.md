# Cards Marketplace

A UK-focused multi-vendor trading card marketplace foundation for Pokémon TCG, Magic: The Gathering, Yu-Gi-Oh!, Disney Lorcana and accessories.

## Technology

- Next.js App Router, React and TypeScript
- Tailwind CSS
- Prisma ORM with PostgreSQL
- Stripe Connect Express, separate charges and transfers
- Signed HTTP-only session cookies (HS256 JWT) and bcrypt password hashes

Third-party game names are plain-text category labels only. Do not add third-party logos, character artwork, card scans or protected assets without permission. Store branding is configured with `NEXT_PUBLIC_STORE_NAME`.

## Local setup

1. Install Node.js 20.9 or later and PostgreSQL.
2. Copy `.env.example` to `.env`.
3. Set `DATABASE_URL` and a random `AUTH_SECRET` of at least 32 characters.
4. Run `npm install`.
5. Run `npx prisma generate`.
6. Run `npx prisma db push` for a local development database, or `npm run db:migrate:dev` when using versioned migrations.
7. Run `npm run dev`.

Open http://localhost:3000. Start local PostgreSQL with `docker compose up -d postgres` if you do not already have a database. The CI workflow uses the committed npm lockfile with `npm ci`.

## Implemented foundation

- Buyer registration, login, logout and session introspection. Login and registration are protected by atomic PostgreSQL-backed fixed-window limits (10 sign-in attempts per 15 minutes and 3 registrations per hour per normalized email); only AUTH_SECRET-keyed HMAC-SHA-256 identifier digests are stored.
- Supplier application flow with server-side role assignment.
- Public product listing API with game/type/search/price filters.
- Supplier-owned inventory creation, editing, CSV import and presigned photo upload; buyer price is calculated as `Math.round(supplierPricePence * 1.13)`.
- Admin supplier approval, disable/enable and payout-hold controls.
- Supplier dispatch endpoint with tracking URL validation, high-value insurance confirmation and optional buyer dispatch email.
- Stripe Connect Express onboarding link generation.
- Stripe PaymentIntent checkout with stock reservation and multi-supplier fulfilment records.
- Stripe webhook signature verification, account capability updates and supplier transfer ledger.
- Admin retry/release of held or failed supplier transfers.
- Admin full/partial refunds using `reverse_transfer: true`; no Stripe application fee is created.
- Guarded, idempotent demo seed script.
- Customer order history, partial/full admin refunds and supplier/admin dashboards.
- Presigned S3-compatible image uploads and optional Resend dispatch emails.
- Unit tests for integer-safe 13% markup and shipping allocation/bands.
- CI applies all committed Prisma migrations to an ephemeral PostgreSQL 16 database and runs concurrent authentication rate-limit integration tests.

## API routes

| Method | Route | Access |
|---|---|---|
| POST | `/api/auth/register` | Public buyer registration |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Signed-in session |
| GET | `/api/auth/me` | Session introspection |
| POST | `/api/suppliers/apply` | Buyer |
| GET | `/account/orders` | Signed-in buyer |
| GET | `/api/products` | Public |
| GET/POST | `/api/supplier/inventory` | Supplier |
| PATCH | `/api/supplier/inventory/:id` | Supplier owner |
| POST | `/api/supplier/inventory/csv` | Supplier |
| POST | `/api/supplier/inventory/photo` | Supplier owner; presign |
| POST | `/api/supplier/inventory/photo/confirm` | Supplier owner; attach uploaded image |
| POST | `/api/supplier/fulfilment/dispatch` | Active supplier |
| POST | `/api/stripe/connect/onboard` | Supplier |
| POST | `/api/stripe/checkout` | Buyer |
| POST | `/api/stripe/webhook` | Stripe signature |
| GET | `/api/admin/suppliers` | Admin |
| PATCH | `/api/admin/suppliers/:id` | Admin |
| POST | `/api/admin/transfers/:id/release` | Admin |
| POST | `/api/admin/refunds` | Admin |

Mutating browser routes require a same-origin request. Session cookies are HTTP-only, SameSite=Lax and Secure in production. Admin accounts are never self-registered; provision the first admin securely through a controlled database operation or the guarded seed.

## Database migrations

Prisma 7 is configured through `prisma.config.ts` and uses the PostgreSQL driver adapter. Versioned SQL migrations are committed under `prisma/migrations/`, including the initial marketplace schema and the authentication rate-limit table. CI verifies that migration files are present; it does not write to the repository. Use `npm run db:migrate:dev` only against a disposable development database and `npm run db:migrate:deploy` for staging/production after review. Do not use `db push` against production.

## Docker deployment

The repository includes a non-root multi-stage Dockerfile using Next.js standalone output. Build with `docker build -t cards-marketplace .` and run with the required environment variables. `/api/health` is a process health check and `/api/ready` verifies PostgreSQL connectivity for a deployment readiness probe. The included `docker-compose.yml` only provides a local development PostgreSQL service.

## Demo seed

The seed is deliberately disabled unless `ALLOW_DEMO_SEED=true`, `NODE_ENV` is not production, and both `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` are unique passwords of at least 16 characters.

Then run:

```bash
npm run db:seed
```

The demo suppliers are marked active for catalogue testing but have no Stripe account. They cannot receive real transfers or complete checkout until each supplier finishes Stripe onboarding and the `account.updated` webhook confirms the transfers capability.

## Stripe test setup

Set test-mode values in `.env`, configure `APP_URL`, set `SHIPPING_STANDARD_PENCE`, `SHIPPING_TRACKED_PENCE` and `SHIPPING_INSURED_PENCE` as integer pence, and register `/api/stripe/webhook` with Stripe CLI or the Stripe Dashboard. Set `S3_*` values for durable photo uploads and `RESEND_API_KEY` plus `EMAIL_FROM` for dispatch emails. Subscribe to `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled` and `account.updated`. Do not use live keys until the full test suite, refund/transfer reconciliation, legal review and production release gates are complete.

## Important limitations / release gates

This repository is not production-ready merely because the scaffold and routes exist. Before accepting real orders:

- Finish browser-based end-to-end tests for registration, basket, checkout, supplier portal and admin controls.
- Add durable product image storage, malware/content validation and image moderation.
- Add transactional email for order, dispatch, refund and supplier events.
- Add database migrations and a real staging PostgreSQL database; do not rely on `db push` for production.
- Add automated integration tests for auth, BOLA, stock races, multi-supplier settlement, webhook retries, transfer holds and partial refunds.
- Reconcile rounding and shipping allocation against an accountant-approved payout policy.
- Complete UK consumer, marketplace, VAT, agency, privacy, cookie and supplier-contract reviews.
- Configure edge/IP-level rate limiting and abuse controls in the hosting or CDN layer (the application limiter is account-keyed), monitoring, backups, restore rehearsal, secrets and deployment rollback.
- Review npm audit findings and pin dependencies with a committed lockfile.

No live Stripe keys, paid services or production infrastructure are included or activated by this repository.

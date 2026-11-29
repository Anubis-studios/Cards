# Cards Marketplace

A UK-focused multi-vendor trading card marketplace foundation for Pokémon TCG, Magic: The Gathering, Yu-Gi-Oh!, Disney Lorcana and accessories.

## Technology

- Next.js App Router, React and TypeScript
- Tailwind CSS
- Prisma ORM with Neon PostgreSQL
- Neon Managed Better Auth (email/password, email verification OTP and password-reset OTP)
- Stripe Connect Express, separate charges and transfers

Third-party game names are plain-text category labels only. Do not add third-party logos, character artwork, card scans or protected assets without permission. Store branding is configured with `NEXT_PUBLIC_STORE_NAME`.

## Local setup

1. Install Node.js 20.9 or later and PostgreSQL.
2. Copy `.env.example` to `.env`.
3. Set `NEON_AUTH_BASE_URL` to the Cards branch Auth URL and generate `NEON_AUTH_COOKIE_SECRET` with `openssl rand -base64 32`. Keep `AUTH_SECRET` as a separate HMAC key for rate-limit identifiers.
4. Set `DATABASE_URL` to the pooled `cards_runtime` connection and `DIRECT_URL` to the direct `cards_migrator` connection. For local PostgreSQL, both may point to the local database.
5. Run `npm ci` and `npx prisma generate`.
6. Run `npm run db:migrate:deploy` to apply committed migrations.
7. Run `npm run dev`.

Open http://localhost:3000. Start local PostgreSQL with `docker compose up -d postgres` if using a local database. Neon Auth requires a reachable Cards Auth URL; the example environment is prefilled with the dedicated Cards project endpoint.

## Implemented foundation

- Neon Managed Better Auth for registration, login, logout, verified-email sessions, email OTP verification and password-reset OTP. Marketplace roles remain in `Users`; verified Neon identities are linked by `auth_user_id`, and server-side role checks continue to use the marketplace database. Login and registration remain protected by atomic PostgreSQL-backed fixed-window limits (10 sign-in attempts per 15 minutes and 3 registrations per hour per normalized email); only AUTH_SECRET-keyed HMAC-SHA-256 identifier digests are stored.
- Supplier application flow with server-side role assignment.
- Public product listing API with game/type/search/price filters.
- Supplier-owned inventory creation, editing, CSV import and presigned photo upload; buyer price is calculated as `Math.round(supplierPricePence * 1.13)`.
- Admin supplier approval, disable/enable and payout-hold controls.
- Supplier dispatch endpoint with tracking URL validation, high-value insurance confirmation and optional buyer dispatch email.
- Stripe Connect Express onboarding link generation.
- Stripe PaymentIntent checkout with stock reservation and multi-supplier fulfilment records.
- Stripe webhook signature verification, account capability updates and supplier transfer ledger.
- Admin retry/release of held or failed supplier transfers.
- No Stripe application fee is created. Paid-order refunds are currently blocked pending a safe separate-transfer reversal workflow.
- Guarded, idempotent demo seed script.
- Customer order history and supplier/admin dashboards.
- Presigned S3-compatible image uploads and optional Brevo or Resend dispatch emails.
- Unit tests for integer-safe 13% markup and shipping allocation/bands.
- CI applies all committed Prisma migrations to an ephemeral PostgreSQL 16 database and runs concurrent authentication rate-limit integration tests.

## API routes

| Method | Route | Access |
|---|---|---|
| GET/POST/PUT/PATCH/DELETE | `/api/auth/*` | Neon Managed Better Auth proxy |
| POST | `/api/auth/logout` | Signed-in session (compatibility endpoint) |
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

Prisma 7 is configured through `prisma.config.ts` and uses the PostgreSQL driver adapter. Versioned SQL migrations are committed under `prisma/migrations/`, including the initial marketplace schema, authentication rate-limit table and nullable unique Neon Auth identity link. CI verifies that migration files are present; it does not write to the repository. Use `npm run db:migrate:dev` only against a disposable development database and `npm run db:migrate:deploy` for staging/production after review. Do not use `db push` against production.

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

Set test-mode values in `.env`, configure `APP_URL`, set `SHIPPING_STANDARD_PENCE`, `SHIPPING_TRACKED_PENCE` and `SHIPPING_INSURED_PENCE` as integer pence, and register `/api/stripe/webhook` with Stripe CLI or the Stripe Dashboard. Set `S3_*` values for durable photo uploads and `BREVO_API_KEY` plus `EMAIL_FROM` for Brevo dispatch emails (or `RESEND_API_KEY` as a fallback). Neon Auth uses a separate SMTP configuration; the Brevo SMTP login/key and a verified sender domain are required to replace Neon’s shared development sender. Subscribe to `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled` and `account.updated`. Do not use live keys until the full test suite, refund/transfer reconciliation, legal review and production release gates are complete.

## Important limitations / release gates

This repository is not production-ready merely because the scaffold and routes exist. Before accepting real orders:

- Finish browser-based end-to-end tests for registration, basket, checkout, supplier portal and admin controls.
- Add durable product image storage, malware/content validation and image moderation.
- Expand transactional email beyond dispatch notifications to order, refund and supplier events.
- Add database migrations and a real staging PostgreSQL database; do not rely on `db push` for production.
- Complete browser-based Neon Auth tests for sign-up, OTP verification, sign-in, sign-out, session restoration, password reset and protected routes. The current CI covers the marketplace DB migrations and rate-limit concurrency but does not yet exercise Neon Auth's hosted email delivery.
- Expand integration coverage for webhook retries, transfer holds, refund reversals and browser-based buyer/supplier/admin journeys.
- Reconcile rounding and shipping allocation against an accountant-approved payout policy.
- Complete UK consumer, marketplace, VAT, agency, privacy, cookie and supplier-contract reviews.
- Configure custom SMTP for production Neon Auth emails (shared Neon SMTP is development-only), trusted production domains, edge/IP-level rate limiting and abuse controls in the hosting or CDN layer (the application limiter is account-keyed), monitoring, backups, restore rehearsal, secrets and deployment rollback.
- Review npm audit findings and keep dependencies pinned in the committed lockfile.

No live Stripe keys, paid services or production infrastructure are included or activated by this repository.


## Staging status and release gates

The staging service is deployed and the automated smoke workflow has verified both /api/health and /api/ready, including a successful PostgreSQL connection. This does not mean the marketplace is production-ready.

Current limitations:
- Neon Auth email/password and OTP features are configured, but the shared Neon sender is development-only. Brevo API support is implemented for dispatch emails; Brevo SMTP credentials and a verified sender domain are still required for real authentication email delivery.
- Image ownership, size and byte-signature validation are implemented and tested, but no S3-compatible bucket is configured yet. Actual uploads and public image access are not verified.
- Stripe test credentials and Connect account are not configured. No real or test payments have been run.
- Paid-order refunds are deliberately blocked until explicit supplier transfer reversals, partial-refund allocation and insufficient-balance recovery are implemented.
- Shipping rates, backup/restore rehearsal, monitoring/alerting, fulfilment/returns workflows and UK legal/tax sign-off remain release gates.

See [docs/production-readiness.md](./docs/production-readiness.md) and [docs/uk-marketplace-launch-compliance.md](./docs/uk-marketplace-launch-compliance.md) for the evidence checklist.

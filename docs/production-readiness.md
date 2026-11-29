# Production-readiness checklist

The repository is a functional implementation baseline, not an approved live marketplace release.

## Engineering gates

- [x] Current main integration commit `2116fd36124e44d31f263e41ee9725b57e666137` passed GitHub Actions (lockfile install, zero-high dependency audit, Prisma generation/schema validation, PostgreSQL 16 migrations, TypeScript, ESLint, unit/integration tests and Next.js production build). Re-run on the final release commit before launch.
- [x] Commit and review the npm lockfile; the CI dependency audit reports zero vulnerabilities at the latest verified run.
- [x] Create and commit versioned Prisma migrations; CI applies them to disposable PostgreSQL 16 successfully.
- [x] Create separate least-privilege Neon staging roles: `cards_migrator` owns the versioned application tables and has schema CREATE; `cards_runtime` has table/sequence DML only and cannot CREATE objects or TRUNCATE. Verified read/write access against staging tables.
- [ ] Configure and verify equivalent least-privilege roles on production before launch.
- [x] Provision dedicated Cards Neon PostgreSQL 17 staging database in London; applied all three committed Prisma migrations and verified migration checksums/history and runtime-role access.
- [ ] Provision a separate durable production database and complete backup/restore rehearsal; staging backup retention and restore rehearsal also remain to be completed.
- [x] CI applies committed migrations to disposable PostgreSQL 16 and tests concurrent login/registration rate-limit enforcement.
- [ ] Add broader integration tests using PostgreSQL and Stripe test mode for registration, supplier ownership/BOLA, stock contention, multi-vendor orders, webhook retries, transfer holds, and full/partial refunds.
- [x] Add database-backed account-keyed login and registration rate limits (10 login attempts per 15 minutes; 3 registrations per hour per normalized email; AUTH_SECRET-keyed HMAC-SHA-256 identifiers; atomic PostgreSQL upsert).
- [x] Integrate Neon Managed Better Auth for email/password signup/sign-in, email-verification OTP and password-reset OTP. Only verified Neon identities are linked to marketplace users; marketplace roles remain database-authoritative. CI passes.
- [ ] Complete browser-based auth E2E (signup, OTP, sign-in, sign-out, session restore, reset and protected-route checks), configure production SMTP and trusted HTTPS origin, and add login abuse detection, audit logs and security monitoring.
- [ ] Add edge/IP-level rate limiting; the app currently enforces database-backed per-email limits.
- [ ] Add a reliable asynchronous job/outbox mechanism for webhook settlement retries, notification delivery and transfer reconciliation.
- [ ] Validate uploaded image bytes, scan for malware, enforce moderation and configure private bucket policy / public CDN access intentionally.
- [ ] Add fulfilment lifecycle reconciliation, delivery tracking and customer returns workflow.
- [ ] Add admin case management for disputes, condition complaints and counterfeit reports.

## Provider configuration

- [ ] Set pooled `DATABASE_URL` (`cards_runtime`), direct `DIRECT_URL` (`cards_migrator`), `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` and independent `AUTH_SECRET` in the selected deployment platform secret manager.
- [ ] Set `APP_URL` to the final HTTPS domain and add that exact HTTPS origin to the Neon Auth trusted-domain allowlist (localhost is currently the only trusted origin).
- [ ] Set all three shipping bands in integer pence: `SHIPPING_STANDARD_PENCE`, `SHIPPING_TRACKED_PENCE`, `SHIPPING_INSURED_PENCE`.
- [ ] Configure Stripe Connect platform country/account, test keys, webhook signing secret, allowed payment methods, return URLs and account capability review.
- [ ] Configure `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL` and bucket CORS for browser PUT uploads.
- [ ] Configure production SMTP for Neon Auth (the shared Neon sender is development-only), plus `RESEND_API_KEY` and a verified `EMAIL_FROM` domain for marketplace notifications.
- [ ] Configure production secrets only through the host's secret manager. Never commit `.env`.

## Legal / operational gates (UK)

- [ ] Confirm legal entity name, registered address, company number and trading name.
- [ ] Obtain professional advice on marketplace agency model, VAT treatment of the 13% markup, seller payouts, platform liability and consumer cancellation rights.
- [ ] Review consumer terms, returns/refunds, privacy notice, cookie consent and supplier terms with UK counsel.
- [ ] Define supplier identity/business verification, sanctions/fraud checks, prohibited items and counterfeit escalation.
- [ ] Agree dispatch SLAs, tracked/insured shipping service requirements and evidence retention.
- [ ] Establish customer support, complaints handling, refund authority and chargeback operations.
- [ ] Confirm insurance and product liability responsibilities.

## Payments safety

The checkout route creates a platform PaymentIntent and the webhook creates destination transfers from the platform charge. The platform retains the difference between buyer price and supplier price as markup; shipping is allocated to suppliers. No Stripe application fee is created in this model. Refunds request `reverse_transfer: true`.

A transfer record marked `PAID` means the Stripe transfer to the connected account was created. It does not mean the connected account's bank payout has arrived. Reconcile Stripe transfer and payout reports before accounting close.

Do not enable live payments until test-mode settlement, partial refund, full refund, webhook replay, payout hold and transfer reconciliation tests pass. The demo seed is blocked when `NODE_ENV=production`.

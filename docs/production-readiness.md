# Production-readiness checklist

The marketplace is deployed to a dedicated **staging** service and its basic database readiness check now passes. It is **not approved for real trading or production release**. Production remains untouched.

## Verified staging state

- [x] Dedicated Render staging service **cards-marketplace-staging** is deployed from **Anubis-studios/Cards** main on the free plan.
- [x] Render staging environment has pooled **DATABASE_URL** (cards_runtime), direct **DIRECT_URL** (cards_migrator), independent **AUTH_SECRET** and **NEON_AUTH_COOKIE_SECRET**; secret values are held in Render and are not committed.
- [x] Re-synced the two database connection strings directly from Neon to Render after an earlier PostgreSQL 28P01 runtime password-authentication error.
- [x] GitHub Actions staging smoke run verified **/api/health** and **/api/ready**; /api/ready returned a connected database. Run: https://github.com/Anubis-studios/Cards/actions/runs/46234514250
- [x] Neon PostgreSQL 17 staging database in London has all three committed Prisma migrations applied: 20261129000000_init, 20261129010000_auth_rate_limits, 20261129020000_neon_auth_user_link.
- [x] cards_runtime can SELECT/INSERT/UPDATE/DELETE and cannot TRUNCATE or CREATE objects in the public schema. cards_migrator remains separate for migrations.
- [x] Neon Auth is configured for email/password, email-verification OTP and password-reset OTP. Staging origin https://cards-marketplace-staging.onrender.com is trusted; localhost remains enabled for local development.
- [x] Auth display name is set to **Cards Marketplace**.
- [x] PR #10 merged: uploaded image objects are checked against supplier/offer ownership, 8 MiB size, object metadata and JPEG/PNG/WebP signatures before being attached. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234343213
- [x] PR #11 merged: daily and post-main-push GitHub Actions smoke checks for process health and database readiness. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234392266
- [ ] Complete browser-based auth E2E: registration, email OTP verification, login, logout, session restoration, password reset and protected-route checks.
- [ ] Verify email delivery end-to-end using a custom SMTP provider. Neon currently uses the shared development sender auth@mail.myneon.app; this is not production-ready.
- [ ] Configure a durable S3-compatible bucket and test real image upload, retrieval, deletion, access policy, CORS and backup/retention. Neon Storage is not available for this project's London region.
- [ ] Add malware scanning, full image decoding/content moderation and a copyright/IP complaint process. Signature validation is not a substitute for those controls.
- [ ] Configure Stripe test mode and complete Connect onboarding, PaymentIntent checkout, webhook replay/retry, multi-supplier transfers, payout holds, full/partial refunds and reconciliation.
- [ ] Add PostgreSQL-backed integration tests for supplier ownership/BOLA, buyer/supplier/admin authorization, stock races, multi-supplier settlement and refund/transfer idempotency.
- [ ] Add a reliable asynchronous outbox/job mechanism for webhook settlement retries, notification delivery and transfer reconciliation.
- [ ] Add edge/IP-level rate limiting, abuse detection, audit logs, monitoring, alerting and log retention.
- [ ] Complete fulfilment lifecycle, delivery tracking, returns, dispute and counterfeit case management.
- [ ] Complete backup scheduling, encrypted offsite copies, checksum verification, isolated restore rehearsal and rollback rehearsal.

## Engineering and CI gates

- [x] Lockfile installation, dependency audit gate, Prisma generation/schema validation, disposable PostgreSQL 16 migrations, TypeScript, ESLint, unit tests and Next.js production build passed on PR #10 and PR #11.
- [x] CI tests concurrent database-backed login and registration rate-limit enforcement.
- [x] Unit tests cover integer-safe 13% markup, shipping allocation/bands and image-signature detection.
- [ ] Expand CI to cover full marketplace integration paths, including BOLA, stock contention, webhook idempotency, multi-supplier settlement, transfer holds and refunds.
- [ ] Re-run the full CI and staging smoke suite on the final release candidate.

## Provider configuration

- [x] Staging APP_URL and Neon Auth trusted origin point to https://cards-marketplace-staging.onrender.com.
- [x] Staging DATABASE_URL, DIRECT_URL, AUTH_SECRET and NEON_AUTH_COOKIE_SECRET are configured in Render's secret environment.
- [ ] Configure all three shipping bands in integer pence: SHIPPING_STANDARD_PENCE, SHIPPING_TRACKED_PENCE, SHIPPING_INSURED_PENCE. Do not invent prices; agree the actual delivery services and buyer charges first.
- [ ] Connect the Stripe account and set test-mode STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET; confirm platform country, account capabilities, return URLs and required webhook events.
- [ ] Configure S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and S3_PUBLIC_BASE_URL, plus bucket CORS and public/private access policy.
- [ ] Configure custom SMTP for Neon Auth and verify sender-domain ownership. The shared Neon sender is development-only.
- [ ] Configure optional marketplace notification email (RESEND_API_KEY, EMAIL_FROM) only after a sender domain is verified.
- [ ] Configure production secrets only through the production host's secret manager after production infrastructure has been reviewed. Never commit .env.

## UK legal and operational gates

See [UK marketplace launch compliance checklist](./uk-marketplace-launch-compliance.md). The checklist is not legal/tax advice and is not signed off.

- [ ] Confirm the legal entity, company number, registered address, trading name and support contact.
- [ ] Obtain solicitor/accountant sign-off on marketplace agency/principal structure, seller contracts, 13% uplift, VAT treatment, shipping and refund allocation.
- [ ] Publish and review marketplace terms, supplier terms, returns/refunds policy, privacy notice and cookie controls.
- [ ] Determine whether UK digital-platform seller reporting applies; if it does, implement seller information collection, verification, annual HMRC reporting and seller statements.
- [ ] Determine seller verification, prohibited goods, counterfeit escalation, consumer complaints and insurance requirements.
- [ ] Review seller and buyer data retention, privacy, cookie/PECR, processor contracts and international data transfers.

## Payments safety

The checkout route creates a platform PaymentIntent and the webhook creates destination transfers from the platform charge. The platform retains the difference between buyer price and supplier price as markup; shipping is allocated to suppliers. No Stripe application fee is created in this model. Refunds request reverse_transfer: true.

A transfer record marked PAID means the Stripe transfer to the connected account was created. It does not mean the connected account's bank payout has arrived. Reconcile Stripe transfer and payout reports before accounting close.

**No live Stripe keys, real payments, production database changes or production customer data are authorised by this checklist.** Keep Stripe test-only until every engineering, provider, legal, tax, backup and operational release gate is signed off. The demo seed remains disabled in production.

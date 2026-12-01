# Production-readiness checklist

The marketplace is deployed to a dedicated **staging** service and its basic database readiness check now passes. It is **not approved for real trading or production release**. Production remains untouched.

## Verified staging state

- [x] Dedicated Render staging service **cards-marketplace-staging** is deployed from **Anubis-studios/Cards** main on the free plan.
- [x] Render staging environment has pooled **DATABASE_URL** (cards_runtime), direct **DIRECT_URL** (cards_migrator), independent **AUTH_SECRET** and **NEON_AUTH_COOKIE_SECRET**; secret values are held in Render and are not committed.
- [x] Re-synced the two database connection strings directly from Neon to Render after an earlier PostgreSQL 28P01 runtime password-authentication error.
- [x] GitHub Actions staging smoke run verified **/api/health** and **/api/ready**; /api/ready returned a connected database. Run: https://github.com/Anubis-studios/Cards/actions/runs/46234886587
- [x] Neon PostgreSQL 17 staging database in London has all five committed Prisma migrations applied: 20261129000000_init, 20261129010000_auth_rate_limits, 20261129020000_neon_auth_user_link, 20261129030000_dispatch_email_outbox and 20261129040000_stripe_transfer_recovery. The transfer recovery migration was applied as cards_migrator and its checksum/finished state and runtime SELECT/UPDATE grants were verified.
- [x] cards_runtime can SELECT/INSERT/UPDATE/DELETE and cannot TRUNCATE or CREATE objects in the public schema. cards_migrator remains separate for migrations.
- [x] Neon Auth is configured for email/password, email-verification OTP and password-reset OTP. Staging origin https://cards-marketplace-staging.onrender.com is trusted; localhost remains enabled for local development.
- [x] Auth display name and staging sender name are set to **Cards Marketplace**. The sender is still Neon’s shared development sender.
- [x] PR #10 merged: uploaded image objects are checked against supplier/offer ownership, 8 MiB size, object metadata and JPEG/PNG/WebP signatures before being attached. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234343213
- [x] PR #11 merged: daily and post-main-push GitHub Actions smoke checks for process health and database readiness. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234392266. Follow-up commit-aware smoke improvement is in PR #32.
- [x] PR #13 merged: route-level supplier BOLA/admin-role tests and PostgreSQL stock-race/transaction-rollback integration tests. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234750390
- [x] PR #14 merged: mocked Stripe webhook tests for multi-supplier transfer allocation, duplicate-event handling and invalid signatures. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234760247
- [x] PR #15 merged: image confirmation tests cover supplier-owned object paths, actual JPEG signature, invalid signatures and oversized objects. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46234910781
- [x] PR #17 merged: paid-order refunds fail closed until supplier transfer reversals are implemented; payout release is blocked for refunded/cancelled/failed orders. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46235358610
- [x] PR #18 merged: Brevo transactional API support added for dispatch notifications, with Resend fallback and mocked delivery tests. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46235431590
- [x] PR #22 merged: product search validates pagination and integer-pence price filters; CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46242780914
- [x] PR #23 merged: failed or unavailable supplier transfers now leave the Stripe webhook unacknowledged with HTTP 500 so Stripe can retry; existing transfer IDs and stable Stripe idempotency keys protect successful transfers during replay. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46243801319
- [x] PR #25 merged: dispatch email status messaging now matches Brevo-first/Resend-fallback behavior. CI passed: https://github.com/Anubis-studios/Cards/actions/runs/46246907368
- [x] PR #27 merged: durable dispatch-email outbox, transactional enqueue, authenticated worker, exponential retry/dead-letter state, and staggered ten-minute GitHub Actions scheduler. CI and staging smoke passed; staging deployment is live. This covers dispatch notifications only, not payment settlement.
- [x] PR #28 merged: outbox worker now validates short-lived GitHub Actions OIDC tokens restricted to this repository, the main branch and the exact scheduled workflow; no manually copied worker secret is required. Main CI run 46248351185 and staging smoke run 46248351180 passed.
- [x] Applied migration `20261129030000_dispatch_email_outbox` to staging and verified the table plus SELECT/INSERT/UPDATE/DELETE grants for `cards_runtime`.
- [x] Verified an actual scheduled OIDC worker run: run 46293898700 completed successfully; both the OIDC token request and POST to the staging worker succeeded. This proves worker authentication and endpoint invocation, not delivery of a real email because provider credentials are not configured.
- [ ] Complete browser-based auth E2E: registration, email OTP verification, login, logout, session restoration, password reset and protected-route checks.
- [ ] Verify email delivery end-to-end using Brevo. Neon Auth currently uses the shared development sender auth@mail.myneon.app; replace it with Brevo SMTP only after a sender domain and SMTP credentials are verified.
- [x] Provisioned a separate Neon Object Storage staging project in Frankfurt (`aws-eu-central-1`) because Object Storage is not available in the London database project's region. Created the `cards-marketplace-images` `public_read` bucket and a Render-only `storage:read`/`storage:write` credential expiring 2027-11-30; credentials are stored only in Render. The Free plan's 5 GB Object Storage allowance and 5 GB shared public-transfer allowance apply. This is staging-only; production data residency and bucket lifecycle still require review.
- [ ] Verify real presigned browser upload, retrieval, deletion, CORS and retention against the provisioned staging bucket; review public-read exposure and moderation before production.
- [ ] Add malware scanning, full image decoding/content moderation and a copyright/IP complaint process. Signature validation is not a substitute for those controls.
- [ ] Configure Stripe test mode and complete Connect onboarding, PaymentIntent checkout, webhook replay/retry, multi-supplier transfers, payout holds, full/partial refunds and reconciliation.
- [ ] Design and implement separate-charge/transfer refund recovery. The current refund route's reverse_transfer flag does not reverse the app's independently created supplier transfers; explicit transfer reversals and an allocation/failure policy are required.
- [x] PR #31 merged: add durable supplier-transfer recovery with database leases, bounded exponential retries, dead-letter state, supplier capability/payout-hold checks, and an OIDC-authenticated staggered ten-minute GitHub Actions schedule. PR CI run 46317625632 and main CI run 46317770712 passed; staging deploy dep-dc6ad1etlv9c73a78400 is live and staging smoke run 46317770720 passed. The migration is applied and verified on the staging Neon branch. A real scheduled OIDC worker invocation is verified: recovery workflow run 46318608648 completed successfully after exact-commit staging verification, acquired its GitHub Actions OIDC token and POSTed to the staging recovery endpoint. This proves protected worker invocation, not an actual Stripe transfer because test-mode Stripe credentials are not configured. This recovers failed webhook transfers after Stripe webhook retries are exhausted; it does not replace Stripe test-mode verification or refund reversals. Stripe webhook retries now cover transient synchronous transfer failures, but Stripe's retry window is finite and is not a substitute for durable reconciliation.
- [ ] Add operational monitoring/alerting for outbox backlog, failed attempts and `DEAD` jobs; confirm a real provider-delivered message after SMTP/API credentials are configured.
- [ ] Add edge/IP-level rate limiting, abuse detection, audit logs, monitoring, alerting and log retention.
- [ ] Complete fulfilment lifecycle, delivery tracking, returns, dispute and counterfeit case management.
- [ ] Complete backup scheduling, encrypted offsite copies, checksum verification, isolated restore rehearsal and rollback rehearsal.

- [x] PR #39 merged: supplier fulfilment dispatch now uses an atomic conditional state transition scoped to fulfilment and supplier; only the winning transition enqueues a dispatch notification. Concurrent losing requests return HTTP 409 without duplicate notification. CI run 46329000155, staging smoke run 46329000056 and transfer recovery run 46329000042 passed; staging deploy is live at commit a33d61f3cef27ac4b0105b9771b78e7b6703d042.
- [x] PR #40 merged: login `next` redirects are validated as same-origin internal paths, including rejection of absolute, protocol-relative and backslash-based external destinations. PR CI run 46330033545 passed.
- [x] Latest main release candidate `5683d70cd66e5a2cfbb8de24dbf8c1894bdf7f93` is live on the dedicated staging service (Render deploy `dep-dc6cu7tbedkc73fl5ca0`). Exact-commit staging smoke run 46334192418, main CI run 46334192438 and OIDC supplier-transfer recovery invocation run 46334192479 all completed successfully. The recovery run verifies protected endpoint invocation only; it does not prove a real Stripe transfer without Stripe test credentials.
- [x] PR #42 merged: supplier-transfer recovery tests cover unauthenticated worker requests, empty queues, idempotent recovery, bounded transient retries, dead-letter transition, competing lease claims, unsettled PaymentIntents and payout holds changing after candidate selection. PR CI and security scan passed.
- [x] Latest main release `a15e19315a276fbfcb84a75970b12d915d873547` is live on the dedicated staging service (Render deploy `dep-dc6dt3rbc2fs73brtg0g`). Main CI run `46340767842`, exact-commit staging smoke/database-readiness run `46340767937` and OIDC supplier-transfer recovery invocation run `46340767878` all completed successfully. The recovery workflow proves protected endpoint invocation, not an actual Stripe transfer; Stripe test credentials are not configured.

## Engineering and CI gates

- [x] Lockfile installation, dependency audit gate, Prisma generation/schema validation, disposable PostgreSQL 16 migrations, TypeScript, ESLint, unit tests and Next.js production build passed on PR #10, #11, #13 and #14.
- [x] CI tests concurrent database-backed login and registration rate-limit enforcement.
- [x] Unit tests cover integer-safe 13% markup, shipping allocation/bands and image-signature detection.
- [x] Route-level tests cover supplier ownership/BOLA and admin-role enforcement.
- [x] PostgreSQL integration tests prove only one concurrent reservation can consume the final stock unit and that a failed multi-item reservation rolls back earlier stock updates.
- [x] Mocked Stripe webhook tests cover multi-supplier transfer allocation, duplicate-event idempotency and invalid signature rejection.
- [x] Brevo dispatch email tests cover provider configuration, sender parsing, API request construction and safe failure handling.
- [x] Image upload confirmation tests cover supplier/offer object ownership, file signatures and size enforcement.
- [x] Refund/payout safety tests prove paid-order refunds are blocked until reversals are supported and refunded/cancelled orders cannot release held supplier funds.
- [ ] Add Stripe test-mode integration tests for Connect onboarding, checkout, transfer holds/release, refunds and separate-transfer reversals. The new recovery worker currently has mocked Stripe route tests only.
- [ ] Add browser E2E tests for the buyer, supplier and admin journeys after real SMTP is configured.
- [x] Re-ran CI and staging smoke on the current main release candidate f7440bef483700588e9c4db92afcd4a7aeea89f4: CI run 46318608744 and staging smoke run 46318608745 passed. Repeat after subsequent changes.

## Provider configuration

- [x] Staging APP_URL and Neon Auth trusted origin point to https://cards-marketplace-staging.onrender.com.
- [x] Staging DATABASE_URL, DIRECT_URL, AUTH_SECRET and NEON_AUTH_COOKIE_SECRET are configured in Render's secret environment.
- [ ] Configure all three shipping bands in integer pence: SHIPPING_STANDARD_PENCE, SHIPPING_TRACKED_PENCE, SHIPPING_INSURED_PENCE. Do not invent prices; agree the actual delivery services and buyer charges first.
- [ ] Connect the Stripe account and set test-mode STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET; confirm platform country, account capabilities, return URLs and required webhook events.
- [x] Set S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and S3_PUBLIC_BASE_URL on the staging Render service using a dedicated expiring Neon storage credential. Do not copy credentials into GitHub or documentation.
- [x] PR #59 extends the OIDC storage smoke worker to configure the exact staging origin's CORS policy, verify browser preflight, perform a presigned PUT, verify authenticated and anonymous public GET, and delete the test object. Await its main CI and exact-commit staging smoke before treating the browser upload path as verified.
- [ ] Add lifecycle cleanup and moderation controls before production; Neon Object Storage stores lifecycle rules but does not enforce expiration.
- [ ] Configure Neon Auth SMTP using Brevo host smtp-relay.brevo.com, port 587, the Brevo SMTP login, SMTP key and a verified sender address. The shared Neon sender is development-only.
- [ ] Configure BREVO_API_KEY and EMAIL_FROM in Render for marketplace dispatch notifications. RESEND_API_KEY remains supported as a fallback.
- [ ] Brevo Free is the selected no-credit-card starting tier (300 transactional emails/day, SMTP and API access, Brevo branding). Verify current limits before launch: https://www.brevo.com/pricing/.
- [ ] Configure production secrets only through the production host's secret manager after production infrastructure has been reviewed. Never commit .env.

## UK legal and operational gates

See [UK marketplace launch compliance checklist](./uk-marketplace-launch-compliance.md). The checklist is not legal/tax advice and is not signed off.

- [ ] Confirm the legal entity, company number, registered address, trading name and support contact.
- [ ] Obtain solicitor/accountant sign-off on marketplace agency/principal structure, seller contracts, 13% uplift, VAT treatment, shipping and refund allocation.
- [ ] Publish and review marketplace terms, supplier terms, returns/refunds policy, privacy notice and cookie controls.
- [ ] Determine whether UK digital-platform seller reporting applies; if it does, implement seller information collection, verification, annual HMRC reporting and seller statements.
- [ ] Determine seller verification, prohibited goods, counterfeit escalation, consumer complaints and insurance requirements.
- [ ] Review seller and buyer data retention, privacy, cookie/PECR, processor contracts and international data transfers.

## Payments safety and refund release gate

The checkout route creates a platform PaymentIntent and the webhook creates **separate transfers** to each supplier, funded from the platform charge. The platform retains the difference between buyer price and supplier price as markup; shipping is allocated to suppliers. No Stripe application fee is created in this model.

The current admin refund endpoint now fails closed with HTTP 409 for paid orders. This is intentional: the previous implementation used **reverse_transfer: true**, but this marketplace creates independent supplier transfers. Stripe documents that the refund option reverses a transfer associated with the charge; it does not replace explicit reversal handling for independently-created transfers. The payout-release endpoint also rejects refunded, cancelled and failed orders. See the [Stripe refund API](https://docs.stripe.com/api/refunds/create), [Stripe transfer reversal API](https://docs.stripe.com/api/transfer_reversals/create) and [separate charges and transfers guide](https://docs.stripe.com/connect/separate-charges-and-transfers).

Before enabling refunds or real payments, decide and implement:
- How partial refunds are allocated to supplier(s), item(s), shipping and platform markup.
- What happens when a supplier's connected account has insufficient available balance for a transfer reversal.
- Whether supplier payouts are delayed/held through the applicable cancellation and return window, and who funds a buyer refund if recovery from a supplier fails.
- Durable reversal records, idempotent retries, reconciliation and an admin exception workflow.

A transfer record marked PAID means the Stripe transfer to the connected account was created. It does not mean the connected account's bank payout has arrived. Reconcile Stripe transfer and payout reports before accounting close.

**No live Stripe keys, real payments, production database changes or production customer data are authorised by this checklist.** Keep Stripe test-only until every engineering, provider, legal, tax, backup and operational release gate is signed off. The demo seed remains disabled in production.


## Latest verified staging release — 2026-12-01

- [x] PR #45 merged as `a4c70c4b7a2b65ba93094fb3f031d971473e659c`: admin operations summary now reports pending email and supplier-transfer queues older than 15 minutes, plus PROCESSING records with expired or missing worker leases. These aggregate counts feed the admin attention-required indicators; no customer or payment records are exposed.
- [x] Main CI run `46546463248` passed for the exact merge commit, including dependency audit, Prisma migration validation/application, type check, lint, unit tests and production build.
- [x] Staging smoke run `46546463184` passed after waiting for the exact merge commit to be live and checking database readiness.
- [x] Supplier-transfer recovery workflow run `46546463159` passed after exact-commit staging verification, OIDC authentication and recovery endpoint invocation. This confirms protected worker invocation, not a real Stripe transfer; Stripe test credentials remain unconfigured.
- [x] Render deploy `dep-dc71clss728c73aibp30` is `live` for the exact merge commit. Render service logs show the Next.js server started successfully after deployment.
- [ ] Real provider email delivery, end-to-end S3 upload/retrieval/deletion/CORS tests, Stripe test-mode end-to-end flows, transfer-reversal refund recovery, backups/restore rehearsal, monitoring/alerting and UK legal/tax sign-off remain release gates. PR #50 adds and passes Chromium browser smoke tests for the public shop, login, registration, password reset and empty basket; this is not yet full buyer/supplier/admin authenticated journey coverage.

The public staging health endpoints could not be independently retrieved by the web fetcher during this review. The GitHub Actions exact-commit staging smoke workflow did pass its `/api/health` and `/api/ready` checks; that workflow result is the current verification evidence.


## Latest verified staging release — PR #50 browser smoke coverage

- [x] PR #50 merged as `7b76d9ea7afaf5c65d5eb145963a8acc308ab69e`: Playwright Chromium browser smoke tests cover the public shop, login, registration, password reset and empty basket.
- [x] PR #50 CI run `46597047189` passed the dependency audit, Prisma checks, type check, lint, unit tests, production build and all browser smoke tests.
- [x] Main CI run `46600803206` passed for the exact merge commit, including Chromium browser smoke tests.
- [x] Staging smoke run `46600803173` passed after waiting for the exact commit to become live and checking database readiness.
- [x] Supplier-transfer recovery workflow run `46600803099` passed after exact-commit deployment verification and OIDC worker invocation. No actual Stripe transfer was processed because the staging database has no eligible transfers and Stripe test credentials are not configured.
- [x] Render deploy `dep-dc77liavcj2c73ct8260` is live for the exact merge commit.
- [ ] Full authenticated buyer/supplier/admin journeys, real email delivery, S3-compatible storage, Stripe test-mode flows, refund transfer reversals, offsite backups/restore rehearsal, alerting and UK legal/tax sign-off remain outstanding.


## Worker schedule reliability adjustment — 2026-12-01

- [x] PR #53 added persistent worker heartbeats and an admin warning for never-run, failed or stale workers. The staging migration `20261201080000_worker_heartbeats` is applied and verified; `cards_runtime` has SELECT/INSERT/UPDATE but not TRUNCATE on the table.
- [x] After PR #53 deployed, both OIDC worker workflows ran successfully against the exact staging commit. Neon confirms both `dispatch-email-outbox` and `stripe-transfer-recovery` recorded SUCCEEDED heartbeats with zero processed jobs. This proves invocation and heartbeat persistence, not actual email delivery or a Stripe transfer.
- [x] PR #54 merged as `1eac6ef44eb27d3c9f63da7d59fd5c941aa6f069`: both workers now use staggered ten-minute schedules at minutes 3, 13, 23, 33, 43 and 53; the 15-minute queue-age threshold is separate from the 20-minute worker-heartbeat threshold. Main CI run `46603435661`, staging smoke `46603435741`, transfer recovery `46603435910` and dispatch worker `46603435678` passed; Render deploy `dep-dc77u97b9u1s7384rrn0` is live. Scheduled events remain best-effort and a recurring run after the new cron change is still being observed.


## Latest verified staging release — PRs #51–#55

- [x] PR #51 merged as `152cc6a7106c84518bcfff9421ac317623381590`: browser tests verify unauthenticated visitors are redirected from `/admin` and `/supplier` to sign-in.
- [x] PR #53 merged as `65b97702b3aa2bc1e1104cbaef5b3442450011a2`: durable worker heartbeats and admin freshness indicators. The additive migration `20261201080000_worker_heartbeats` is applied to staging and verified with checksum/history; runtime has SELECT/INSERT/UPDATE and no TRUNCATE.
- [x] Both OIDC workers successfully ran against the exact PR #53 staging deployment and recorded `SUCCEEDED` heartbeats. Latest PR #55 deployment also triggered both workers successfully: transfer recovery run `46604055137`, dispatch outbox run `46604055196`. Staging database heartbeat rows show both completed successfully at 2026-12-01 08:08 UTC with zero jobs processed. This verifies invocation and database persistence, not actual email delivery or Stripe transfer.
- [x] PR #55 merged as `7efd2a3fc5fd3d0add0a60796c166c2a27a80228`: admin-only integration readiness indicators for Neon Auth connection, dispatch email provider, S3 storage, Stripe test-mode credentials and all three shipping bands. Only presence flags/provider/mode are exposed; no secret values, endpoints or prices are returned. Live Stripe keys are not treated as staging-ready.
- [x] PR #55 CI run `46603675741` and main CI run `46604055155` passed, including dependency audit, Prisma checks, typecheck, lint, unit tests, build and Chromium browser smoke tests.
- [x] PR #55 staging smoke run `46604055277` passed; transfer recovery `46604055137` and dispatch worker `46604055196` passed after exact-commit staging verification and OIDC authentication. Render deployment `dep-dc780ahsrm7s73ckptm0` is live.
- [ ] Neon Auth still uses Neon's shared development sender `auth@mail.myneon.app`; configure a verified SMTP sender before real customer email verification/password-reset use. Stripe test credentials/Connect verification and shipping-rate decisions remain external integration gates.
- [ ] Full authenticated buyer/supplier/admin journeys, real transactional email delivery, S3 upload/retrieval lifecycle, Stripe test-mode checkout/transfers/refunds, transfer-reversal recovery, encrypted offsite backups/restore rehearsal, alerting and UK legal/tax sign-off remain outstanding.


## Staging object storage wiring — 2026-12-01

- [x] Neon organization plan confirmed Free; created `cards-marketplace-assets-staging` in Frankfurt (`aws-eu-central-1`) because Neon Object Storage is unavailable in the existing London database project's region.
- [x] Created the `cards-marketplace-images` bucket with `public_read` access to match the current marketplace's public image URL contract. Writes remain credential-protected.
- [x] Created a dedicated Render staging credential limited to `storage:read` and `storage:write`, with an expiry, and set the S3 endpoint, region, bucket, public base URL and credentials directly on the staging Render service. The credential secret is not committed or echoed.
- [x] PR #57 merged as `df0b8b62d15306d2461a4a58e0dd65cd331845ba`: AWS SDK path-style addressing and Neon-compatible presigned PUT checksum behavior. PR CI run `46608919764` passed.
- [x] PR #58 merged as `0f0ef5bf6b688467b6e24c5bab60efba9792e1b3`: OIDC-protected staging storage smoke writes, reads and deletes a temporary object. Main CI `46610071060`, staging smoke `46610070923`, transfer recovery `46610071037`, dispatch worker `46610071062` and storage smoke `46610070963` passed. Storage smoke left no objects in its test prefix.
- [x] PR #59 merged as `7d09739010f8779a07fc705555932766a593ffe8`: the staging smoke now configures exact-origin CORS, verifies OPTIONS preflight, performs a real presigned PUT, verifies authenticated S3 GET and anonymous public GET, and deletes the temporary object. Main CI `46611535003`, staging smoke `46611535252`, transfer recovery `46611535106`, dispatch worker `46611534994` and storage smoke `46611535005` all passed. Render deployment `dep-dc78n8vb9u1s7385t69g` is live for the exact commit.
- [ ] Complete a real authenticated supplier browser journey through `/api/supplier/inventory/photo` and `/confirm`, including cross-supplier and invalid-image rejection. Public-read uploads still require abuse/moderation, takedown and retention controls before production.


## Browser-compatible staging image storage — PR #59

- [x] The live staging worker has verified browser-style presigned PUT, exact-origin CORS preflight, authenticated S3 GET, anonymous public GET and immediate deletion. The object-storage smoke workflow runs after every main deployment and daily.
- [ ] Review whether public-read product photos are appropriate for all supplier uploads; add moderation, takedown and lifecycle cleanup before production.


## Latest staging release — PR #57–#59 (2026-12-01)

- [x] Main branch is `7d09739010f8779a07fc705555932766a593ffe8`; Render staging deployment `dep-dc78n8vb9u1s7385t69g` is live for this exact commit.
- [x] CI run `46611535003` passed dependency audit, Prisma schema/migration validation, typecheck, lint, unit tests, build and Chromium browser smoke tests.
- [x] Exact-commit database readiness smoke run `46611535252` passed.
- [x] OIDC supplier-transfer recovery `46611535106` and dispatch-email worker `46611534994` passed exact-commit deployment checks and endpoint invocation.
- [x] OIDC object-storage smoke run `46611535005` passed real CORS preflight, presigned PUT, authenticated GET, public GET and DELETE. Neon confirms the `internal-smoke/` prefix is empty after cleanup.
- [ ] This is still a staging storage integration check, not proof of a real supplier login/upload/confirmation journey or moderation workflow.


## Supplier image cleanup hardening — PR #61 (2026-12-01)

- [x] PR #61 merged as `cd3b371e2bf6aae66ad94ddd21a9547ba6c36807`: invalid, oversized or unreadable uploaded image objects are deleted on a best-effort basis after validating supplier/offer ownership and the UUID object key. Failed verification never attaches the URL to the offer.
- [x] PR #61 CI run `46613116771` and main CI run `46613562997` passed dependency audit, Prisma checks, typecheck, lint, unit tests, build and Chromium browser smoke tests.
- [x] Exact-commit staging smoke `46613562771`, OIDC storage smoke `46613562820`, transfer recovery `46613562784` and dispatch worker `46613562999` passed. Render deployment `dep-dc78t6ajnfac739k2ke0` is live for the exact merge commit.
- [ ] Abandoned uploads that are never confirmed still need a durable pending-upload expiry/cleanup worker. Public-read bucket content also needs production moderation, takedown and retention controls.


## Latest staging release — PRs #63–#67 (2026-12-01)

- [x] PR #63 merged as `d2c8eb57562d4ded36aea586dcee734e650410cb`: Chromium tests exercise the sign-in, registration and password-reset error states when Neon Auth is unreachable. PR CI run `46622819663` passed. These are failure-state UX tests, not a successful authenticated-session or real email-delivery test.
- [x] PR #64 merged as `46528b5e7b55d003276bc1c682d4f445e558d6fa`: catalogue cards now display the first supplier photo with a placeholder fallback, and the basket no longer advertises a fixed £4.95 shipping charge; the checkout server selects the configured shipping band. PR CI run `46622733701` passed. Main CI `46623197910`, staging readiness `46623197939`, object storage smoke `46623197968`, transfer recovery `46623198124` and dispatch worker `46623198038` passed. Render deployment `dep-dc79o5qjnfac739l8ho0` was live.
- [x] Product detail page added in commit `00201f53f7e7e67324d3bcf54df0730a89346384`: displays active approved offers, supplier, condition, language, stock, GBP price and verified photos; handles database unavailability separately from missing products. This commit is included in the validated main build and staging deployment.
- [x] PR #65 merged as `ae5ac5297fdeb93a9de2f2b41ebec1b90b257160`: presigned supplier-image URL route tests cover supplier session, same-origin enforcement, supplier/offer ownership, allowed MIME types, 8 MiB size limit, five-minute URL expiry, object key scope and fail-closed storage configuration. PR CI run `46623385004` passed. Main CI `46623874048`, staging readiness `46623874100`, object storage smoke `46623874106`, transfer recovery `46623873983` and dispatch worker `46623873961` passed. Render deployment `dep-dc79q2feku0c73demdvg` was live.
- [x] PR #67 merged as `b523f18a53634082205f86567fd4dbc8d60533ad`: catalogue photos and titles link to the new product detail page. PR CI run `46624007076` passed. Main CI `46624508430`, exact-commit staging readiness `46624508361`, object storage smoke `46624508397`, transfer recovery `46624508309` and dispatch worker `46624508572` all passed. Render deployment `dep-dc79rr8jo6nc73f76idg` is live for this exact main commit.
- [ ] Staging currently contains one marketplace user but no supplier profiles, offers or orders. The public shop therefore has no real catalogue inventory yet. Do not invent real stock or seller identities; use explicitly labelled demo fixtures only if a demo catalogue is required.
- [ ] A recurring scheduled worker invocation after the new ten-minute cron change has not yet been observed. Latest scheduled workflow history still shows the older 04:48 UTC event; push-triggered OIDC runs above pass. GitHub scheduled workflows are best-effort; keep monitoring schedule events rather than treating push-triggered runs as proof of recurring execution.
- [ ] Real supplier registration/approval, authenticated supplier photo upload and confirmation, email OTP delivery, real transactional email delivery, Stripe test-mode checkout/Connect/transfers, transfer-reversal refunds, encrypted backups/restore rehearsal, lifecycle cleanup/moderation/takedown and UK legal/tax sign-off remain open.


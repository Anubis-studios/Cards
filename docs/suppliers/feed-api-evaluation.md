# Feed API supplier-platform evaluation

**Status:** technical candidate only — not approved for production or checkout  
**Reviewed:** 2026-12-01  
**Marketplace:** Cards Marketplace

## Decision

Feed API is technically promising, but it is **not yet a verified TCG supplier source**. Its public documentation describes a multi-supplier wholesale marketplace and an API that can list the reseller's catalogue, suppliers, stock, prices, orders, shipments, cancellations and returns. However, the actual supplier directory and product catalogue require an approved reseller API key. Public evidence does not establish that any currently trading supplier offers Pokémon, Magic: The Gathering, Yu-Gi-Oh!, One Piece or other TCG stock.

Do not enable the integration, publish supplier products, accept customer orders against it, or represent it as a contracted supplier until the checks below pass.

## Publicly documented API capabilities

- Base URL: `https://api.feedapi.co.uk/v1`
- Authentication: `x-api-key` header; keys are generated in the reseller dashboard.
- Rate limit: 60 requests/minute per account.
- Product catalogue: list products, individual products and variants; catalogue entries expose stock quantities and computed reseller prices.
- Catalogue limitation: `GET /products` returns only products explicitly added to the reseller's catalogue, not every product on the whole platform.
- Incremental synchronisation: `updated_since` on product listing.
- Suppliers: list suppliers and inspect whether each can currently accept orders.
- Inventory: read stock movements and subscribe to low/out-of-stock and product update events.
- Orders: `POST /orders` accepts the customer's delivery address and places a supplier order. Use an external reference or idempotency key to prevent duplicate orders.
- **Payment risk:** the API documentation explicitly says `POST /orders` is the only call that takes a payment. A payment card must be on file in the Feed API dashboard; otherwise the endpoint returns 402. Do not call this endpoint during investigation or staging tests unless a separately approved, isolated test-payment mechanism is confirmed.
- Fulfilment: order lifecycle webhooks include shipment and delivery events; webhook payloads are HMAC-SHA256 signed.
- Cancellations: documented while an order is pending or confirmed.
- Returns: documented return request endpoint for delivered orders; confirm the exact return-window policy and supplier responsibility before use.

These capabilities describe the platform API, not proof that any particular supplier stocks TCG products or offers white-label packaging.

## Access and commercial unknowns

- API keys are available in the reseller dashboard, but the documentation explicitly limits API access to approved reseller accounts.
- Publicly accessible documentation does not establish that account approval is automatic or instant.
- Public supplier listing endpoint is authenticated; the sample supplier in the docs is illustrative and is not evidence of a real supplier.
- No verified public TCG supplier directory or TCG catalogue has been found.
- No authoritative public pricing/commission schedule, minimum order, shipping charges, packaging policy, returns liability, VAT treatment or service-level commitment has been verified.
- The UsefulAPI third-party MCP connector requires the reseller's API key; its free tier is 50 tool calls/month and paid plans are optional. Do not use or subscribe to paid tiers.

## Mandatory go/no-go checks

1. Obtain an approved reseller account and a least-privilege, read-only API key first.
2. Call `GET /v1/suppliers` and capture the actual supplier names, countries, websites and `can_accept_orders` flags.
3. Call `GET /v1/products` and inspect real product records and variants for TCG brands, sealed products, singles, accessories, GTIN/SKU, stock quantity, wholesale price, computed price, currency and category.
4. Confirm directly with the relevant supplier that TCG goods are genuine/authentic, available for UK resale, and that direct-to-customer dispatch is permitted.
5. Confirm dispatch origin, shipping costs and timeframes, tracking, packaging/branding, invoices/packing slips, returns address, damaged/lost parcel process, cancellation rules, VAT/import duties and product allocation limits in writing.
6. Confirm platform and supplier fees, minimum order values, payment timing, refunds and chargeback responsibility.
7. Test catalogue sync, stock changes, idempotent order creation, cancellation, shipment webhooks and returns in a non-customer environment **without invoking any payment-taking order endpoint** until a safe test mode is documented.
8. Have legal/consumer terms reviewed before enabling customer sales.

## Safe implementation plan after verification

- Build a provider adapter behind a feature flag, disabled by default.
- Store the API key only as a server-side secret; never expose it to the browser or commit it.
- Start with read-only catalogue and stock sync into a quarantined supplier-import state.
- Do not auto-publish imported items; require validation of product identity, condition, language, edition, authenticity, price, VAT and shipping.
- Never create supplier orders from customer checkout until supplier, pricing, shipping and returns checks pass and an explicitly approved, isolated test-payment flow has been verified.
- Use idempotency keys, signed webhook verification, retries with bounded backoff, audit logs and reconciliation.
- Keep Stripe in test mode; do not create real charges, supplier payments or transfers during integration testing.
- Production services and customer checkout remain untouched until separate release approval.

## Sources

- Feed API v1 reference: https://docs.feedapi.co.uk/
- Supplier endpoint: https://docs.feedapi.co.uk/suppliers
- Product endpoint: https://docs.feedapi.co.uk/products
- Orders endpoint: https://docs.feedapi.co.uk/orders
- Inventory endpoint: https://docs.feedapi.co.uk/inventory
- Webhook events: https://docs.feedapi.co.uk/webhooks
- Third-party MCP tool description and pricing: https://usefulapi.io/feed-api/

## Current conclusion

**Conditional candidate — do not integrate into live checkout.** The API's technical surface is sufficient to plan an adapter, but actual TCG inventory and supplier terms remain unverified. The next blocker is obtaining authenticated read-only access or a supplier catalogue sample, not writing production order code.

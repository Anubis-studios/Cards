# TCG Wholesale HQ supplier selection and integration gate

Status: **selected as preferred supplier candidate; not yet onboarded or approved**.

Selected supplier: TCG Wholesale HQ (GG Collectables & Trading, Western Australia)
Website: https://tcgwholesalehq.com/

## Why selected

The supplier's published FAQ says it permits dropshipping. Its shipping policy describes orders being fulfilled by partner suppliers and shipped directly to customers. Its wholesale catalogue API advertises product, image, price and stock data with scheduled refreshes.

Public references checked on 1 December 2026:

- FAQ: https://tcgwholesalehq.com/pages/faqs
- Shipping and fulfilment: https://tcgwholesalehq.com/pages/shipping-fulfilment
- Shipping policy: https://tcgwholesalehq.com/policies/shipping-policy
- Wholesale catalogue API: https://tcgwholesalehq.com/pages/wholesale-api
- Terms: https://tcgwholesalehq.com/policies/terms-of-service
- Legal notice: https://tcgwholesalehq.com/policies/legal-notice

## Critical integration limits

1. Wholesale account approval is required.
2. API access is a separate, manually reviewed approval.
3. The published API is read-only catalogue data. It does not place wholesale orders, reserve stock, take payment or automatically fulfil marketplace customer orders.
4. The supplier describes a buying-agent/sourcing model and products shipped from Japan. Do not assume UK-held stock or UK domestic fulfilment.
5. Published information says dropshipping is allowed, but does not establish that every catalogue item can be sent to UK end customers under the marketplace's intended workflow.
6. UK import VAT, customs duty, customs handling, consumer returns, delivery loss/damage handling, and importer-of-record responsibilities must be confirmed before enabling UK customer checkout.
7. Do not create a supplier account, accept terms, place paid orders, expose customer data, or promise delivery/stock until the marketplace owner has an approved wholesale account and the operating model is verified.

## Proposed customer-facing disclosure (draft; legal review required)

> **Third-party fulfilment:** Some products are sourced from specialist supply partners and may be dispatched directly to you by the relevant supplier or its logistics provider. Orders may arrive in separate parcels, and dispatch packaging or documentation may identify the fulfilment supplier. Cards Marketplace remains your point of contact for order support and will handle your order in accordance with the applicable consumer rights and our published returns and refund policy. Delivery estimates, stock availability and any applicable import charges will be shown or explained before you complete your purchase where required.

Do not publish this clause until the marketplace's legal seller identity, returns address, consumer-facing returns process, tax treatment and supplier arrangement have been confirmed. Do not state that TCG Wholesale HQ is a contracted "partner" until a wholesale account/relationship has actually been approved.

## Staged implementation plan

- [ ] Obtain and verify the marketplace's legal trading entity and business details for the wholesale application.
- [ ] Apply for wholesale access through TCG Wholesale HQ.
- [ ] Obtain written confirmation of UK dropship availability, shipping costs, dispatch times, tracking, returns/RMA process, damaged/lost parcel process and import/VAT handling.
- [ ] Apply separately for catalogue API access.
- [ ] Implement a server-side, read-only catalogue importer only after API approval. Store API credentials only in Render secrets; never in source control or browser code.
- [ ] Map supplier SKU, variant, language, condition, stock, wholesale price, commission, FX conversion, landed cost and retail price without inventing unavailable data.
- [ ] Keep imported stock unpublished until stock and UK landed cost are validated.
- [ ] Implement an explicit order procurement/fulfilment workflow. The read-only API is not an order API; do not imply automatic fulfilment.
- [ ] Run a low-value test order only after explicit owner approval and confirmation of total cost.
- [ ] Enable customer sales only after checkout, delivery, returns, consumer disclosures and reconciliation pass staging tests.

## Safety and release constraints

- Staging only; do not change production.
- Stripe test mode only; no real charges, transfers or payouts.
- No paid service or recurring commitment without explicit approval.
- Never fabricate stock, prices, delivery promises, API access or supplier approval.
- CI must pass before merge; staging verification before any release.

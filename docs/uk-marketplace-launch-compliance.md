# UK marketplace launch compliance checklist

**Status: not signed off.** This is an engineering and evidence checklist, not legal or tax advice. Do not enable real checkout or open the marketplace to trading until the operator's actual business model has been reviewed by a UK solicitor and accountant and the required policies and controls are implemented.

## 1. Establish the legal operating model

- [ ] Confirm the contracting legal entity, company number (if applicable), registered/trading address, support email and telephone number.
- [ ] Decide and document whether the marketplace is an agent, disclosed intermediary, reseller/principal, or another structure. Identify who contracts with the buyer for each sale and who is responsible for fulfilment, returns, refunds and statutory remedies.
- [ ] Confirm whether the platform's 13% buyer-price uplift is a platform fee, seller commission, resale margin or another charge. Document who bears it, how it is displayed, how it is invoiced and its VAT treatment.
- [ ] Confirm the platform's role under HMRC's online-marketplace test. HMRC considers whether the platform permits third-party sales and is involved in setting sale terms, enabling customer payments, and ordering or delivery. The actual facts and contracts matter.
- [ ] Record the intended territories and seller eligibility rules, including Great Britain and Northern Ireland distinctions.

## 2. Buyer-facing consumer information

Before a buyer is invited to purchase, have the solicitor verify that the listing and checkout clearly present, as applicable:

- [ ] The main characteristics and condition of the card/product (including language, edition/set, grading, defects, authenticity and any relevant accessories).
- [ ] The identity of the actual seller and how to contact them.
- [ ] The full price payable, including the 13% uplift and delivery charges, with no misleading or late-added fees.
- [ ] Accepted payment methods, delivery method/cost/timing, split-supplier shipments and who is responsible for dispatch.
- [ ] Cancellation rights, returns process, refund timing, complaint route and the party responsible for each obligation.
- [ ] The marketplace's own role and the distinction between platform support and the seller's obligations.
- [ ] A genuine-review process and controls against fake, misleading or incentivised reviews.

The DMCC Act 2024 unfair-commercial-practices regime came into force on 6 April 2025. Government guidance says an invitation to purchase must include key information such as product characteristics, full price, seller identity/contact, payment, delivery, cancellation and complaints. Have counsel map the actual screens and user journeys to the applicable requirements.

## 3. Cancellation, returns and disputes

- [ ] Have counsel map the Consumer Contracts Regulations 2013 to the actual seller/platform contract model. For ordinary distance sales of goods, regulation 30 generally sets a 14-day cancellation period after the consumer (or their nominated recipient) receives the goods; multi-shipment orders can run from receipt of the last item. Confirm any applicable exceptions rather than assuming trading cards are exempt.
- [ ] Implement a buyer cancellation request and auditable return/refund workflow, including partial and multi-supplier orders.
- [ ] Define return addresses, return postage allocation, item-condition checks, lost/damaged-in-transit handling and refund deadlines.
- [ ] Define counterfeit, altered, misgraded, not-as-described and suspected stolen-card escalation, evidence capture, seller suspension and buyer remedies.
- [ ] Preserve the order, listing, seller, dispatch, tracking, refund and support evidence needed to resolve disputes and chargebacks.

## 4. VAT and tax

- [ ] Obtain an accountant's written view on whether the business is an online marketplace operator for VAT purposes and whether the platform is treated as making deemed supplies in any seller/location scenarios.
- [ ] Determine VAT treatment by seller establishment, goods' location at sale, buyer status, import/consignment value, product type and Northern Ireland rules.
- [ ] Decide whether the operator must register for VAT and which records/invoices must be issued. Do not infer VAT treatment from the 13% uplift or Stripe's payment flow.
- [ ] Define seller VAT-number collection/verification and business-buyer handling if applicable.
- [ ] Reconcile VAT, supplier proceeds, platform margin, shipping, refunds, chargebacks and Stripe fees in accounting records.
- [ ] Confirm statutory retention periods with the accountant and implement retention/deletion rules accordingly.

## 5. HMRC digital-platform seller reporting (DPR)

- [ ] Determine whether Cards is a reporting or excluded platform operator under HMRC's digital-platform rules and register/notify HMRC as required. HMRC guidance says UK-resident, UK-incorporated or UK-managed platform operators may have registration obligations.
- [ ] If reportable, collect and verify the required seller data by the end of each reportable calendar year. For individuals this can include full name, home address, date of birth and tax identification number; for entities it can include legal name, business address and registration/tax number.
- [ ] Determine reportable-seller exclusions precisely. HMRC's seller guidance describes the goods-seller threshold as fewer than 30 sales **and** less than EUR 2,000 in the calendar year; have the current rules checked before relying on an exclusion.
- [ ] Build a secure annual reporting/export process, seller statement delivery, correction process and audit trail. Reports are generally due by 31 January after the reportable year.
- [ ] Retain collected/verified information and reporting evidence for the required period, restrict access, and document the lawful basis, privacy notice and security controls for this additional seller data.
- [ ] Do not collect National Insurance numbers, dates of birth or other tax identifiers until applicability, lawful basis, purpose, retention and access controls have been approved.

## 6. Privacy, cookies and security

- [ ] Publish a privacy notice identifying the legal controller, purposes, lawful bases, data categories, recipients/processors (Neon, Render, Stripe, email and storage providers), retention, international transfers and user rights.
- [ ] Put data-processing agreements and transfer safeguards in place with each provider where required; determine controller/processor roles.
- [ ] Inventory cookies, local storage, pixels, analytics and embedded third-party scripts. Obtain prior consent for non-essential storage/access technologies where required; do not pre-enable them.
- [ ] Implement an accessible cookie preference control and record consent where needed.
- [ ] Assess the ICO data-protection fee requirement and any applicable exemption.
- [ ] Complete a data-protection risk assessment/DPIA if the planned processing is likely to create high risk; document breach response and subject-rights handling.
- [ ] Confirm retention/deletion, access logging, least privilege, backups, restore tests and incident response.

## 7. Operational release gates

- [ ] Custom transactional SMTP configured and tested for verification, password reset, order, dispatch and refund emails.
- [ ] Durable S3-compatible image storage configured; actual object upload, public access, deletion and backup/retention tested.
- [ ] Image validation, malware/content moderation and copyright/IP complaint workflow tested.
- [ ] Stripe test-mode Connect onboarding, buyer payment, webhook retries/idempotency, multi-supplier transfer, transfer hold/release, full/partial refund and reconciliation tests pass.
- [ ] BOLA/IDOR tests cover buyer, supplier and admin routes; stock-race tests prove inventory cannot go negative or be oversold.
- [ ] Database backup schedule, offsite encrypted copies, checksum verification and isolated restore rehearsal pass.
- [ ] Monitoring, alerting, log retention, rollback and support escalation are tested.
- [ ] No live Stripe keys or production customer data until every release gate is signed off.

## Official references

- HMRC, [VAT for online marketplace operators](https://www.gov.uk/guidance/charging-vat-when-goods-are-sold-if-youre-an-online-marketplace-operator)
- HMRC, [Reporting sellers to HMRC as a digital platform operator](https://www.gov.uk/government/collections/reporting-sellers-to-hmrc-if-youre-a-digital-platform-operator)
- HMRC, [Collect and verify digital-platform seller information](https://www.gov.uk/guidance/collect-and-verify-digital-platform-seller-information)
- HMRC, [Register as a digital platform operator](https://www.gov.uk/guidance/register-to-carry-out-digital-platform-reporting)
- Department for Business and Trade, [What businesses need to know about unfair commercial practices](https://www.gov.uk/government/publications/what-businesses-need-to-know-about-unfair-commercial-practices/what-businesses-need-to-know-about-unfair-commercial-practices)
- Consumer Contracts Regulations 2013, [regulation 30 — normal cancellation period](https://www.legislation.gov.uk/uksi/2013/3134/regulation/30)
- ICO, [How to comply with PECR storage and access technology rules](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-comply-with-the-pecr-rules/)
- ICO, [Privacy notices and cookies](https://ico.org.uk/for-organisations/advice-for-small-organisations/privacy-notices-and-cookies/cookies-and-privacy-notices-in-detail)

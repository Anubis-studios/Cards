# Cards Marketplace

A UK-focused multi-vendor trading card marketplace foundation.

## Supported categories

- Pokémon TCG
- Magic: The Gathering
- Yu-Gi-Oh!
- Disney Lorcana
- Accessories

Game and brand names are used as plain text for product categorisation only. Do not add third-party logos, character artwork, card scans, or other protected brand assets without the relevant rights.

## Technology

- Next.js App Router, React and TypeScript
- Tailwind CSS
- Prisma ORM with PostgreSQL
- Stripe Connect integration (not yet configured)
- Redis and Meilisearch integration points (not yet configured)

## Getting started

1. Install Node.js 20.9 or later.
2. Copy `.env.example` to `.env` and provide a PostgreSQL connection string.
3. Install dependencies with `npm install`.
4. Generate Prisma Client with `npx prisma generate`.
5. Apply the schema to a development database with `npx prisma db push`.
6. Start the development server with `npm run dev`.

Open [http://localhost:3000](http://localhost:3000).

## Important status

This commit establishes the application and data-model starting point only. It does not yet implement live checkout, Stripe Connect transfers, supplier onboarding, fulfilment workflows, CSV importing, image storage, refunds, email notifications, or production deployment. Those features must be implemented and tested before accepting real orders.

All monetary values in the data model are integer pence. Never use floating-point values for money. Stripe test mode must be used during integration testing; do not add live keys to source control.

## Branding

Set `NEXT_PUBLIC_STORE_NAME` to the store's trading name. Keep third-party game names as plain text and use original marketplace branding.

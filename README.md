# Babufly Airlines

An original airline website portfolio project with a responsive frontend, Cloudflare Workers API and D1 schema. It demonstrates flight search, test reservations, account-scoped records, support and travel guides. It does not sell tickets, use live airline inventory or process payments.

## Getting started

```sh
npm ci
npm test
npm run db:local
npm run dev
```

Requires Node.js 22 or newer. API account operations fail closed unless Cloudflare Access is configured with a valid signed identity.

## Deploy your own private staging instance

Create a D1 database in your own Cloudflare account and set its ID in `wrangler.jsonc`. Configure Cloudflare Access for your approved testers and set the Worker variables `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` with your own application issuer and audience. Keep the staging application private, preview URLs off, and tokens outside source control. Apply migrations with `npm run db:remote` and deploy with `npm run deploy`.

This public source snapshot deliberately excludes the original deployment configuration, commit history and live data. Public visitors cannot access the original staging database through this repository.

## Architecture

Static frontend → same-origin Worker API → D1. JWT signature and issuer/audience verification are exercised by synthetic authentication tests. Real customer authentication, commercial ticketing, payment processing and further production security review are not included.

## Public GitHub Pages preview

The `docs/` folder is a static portfolio experience published via GitHub Pages. Flight search demonstrates illustrative in-browser fares; reservation creation, account operations, and support submission are deliberately disabled. No live database, customer data, or payment information is accessed. The `public/` and `src/` directories retain the clean, separately deployable Worker source.

# Architecture review and way forward

Written 2026-09-06. Updated 2027-01-01: the site is hosted on Vercel, and Supabase in Docker is
for local development only (see `ENVIRONMENTS.md`). Goals set by Daniel:
simplicity, fastest path to a first sale, and a repo that can serve as a boilerplate for
subscription-free ecommerce.

## 1. What exists today

```
Notion (drafts)  --notion-to-sanity.ts-->  Sanity (content, images)
                                                 |
                                   sanity-to-supabase.ts
                                                 v
                                   Supabase (price, sizes, stock, orders)
                                                 |
                              health-check.ts audits all three
                                                 v
                          Next.js 16 site merges Sanity + Supabase per product
```

- Site: `apps/web`, Next.js 16 App Router, SCSS Modules, sv/en routing, localStorage cart.
- CMS: Sanity cloud project `ujhkm2yt`, dataset `production`. Studio in `apps/studio`,
  never deployed (runs locally with `npm run studio:dev`).
- Orders DB: Supabase, only as a local CLI stack in Docker so far; tables `orders`,
  `order_items`, `products`, `product_variants`.
- Deployment: none that is public. A test copy runs in Docker on a private network; it is retired
  when Vercel works.
- Checkout: placeholder page. No order is ever written. Klarna blocked on credentials.

### Defects found (all cheap)

| Defect | Where |
|---|---|
| Prices stored as whole kronor, formatted as cents (799 renders 7,99 kr) | `lib/utils/formatPrice.ts` vs `supabase/seed.sql` |
| Collection page passes products without pricing into the grid and crashes | `app/[locale]/collections/[slug]/page.tsx` |
| Locale and slug string-interpolated into GROQ | `lib/sanity/queries.ts` |
| `/api/sanity` accepts arbitrary GROQ from the browser | `app/api/sanity/route.tsx` |
| Studio default locale `sv`, web default `en` | `apps/studio/sanity.constants.ts`, `apps/web/i18n-config.ts` |
| `decrement_stock` RPC called but never created | `lib/supabase/products.ts`, migrations |
| Products missing a Supabase row are silently hidden or 404 | `shop/page.tsx`, `shop/[slug]/page.tsx` |
| Unused schemas inherited from madit.se (`testimonial`, decorative `category`) | `apps/studio/schemas` |

### The core problem

Three systems own one product, and three scripts exist only to keep them in agreement. For a
catalog of three to fifteen products this is the main reason the shop cannot sell yet.

## 2. Recommendations

1. **One owner for the catalog.** Move price, compare-at price and a `variants` array
   (size, SKU, stock) into the Sanity `product` schema. Supabase keeps only `orders` and
   `order_items`. Delete `products`, `product_variants`, the seed, `sanity-to-supabase.ts`,
   `health-check.ts`, the pricing merge and the hidden-product failure mode. Stock is
   decremented from the payment webhook with Sanity's atomic `dec()` patch.
2. **Notion off the critical path.** Keep `notion-to-sanity.ts` as optional tooling for
   drafting; never require it. Sanity Studio already has localization, rich text and images.
3. **Stripe Checkout instead of waiting for Klarna.** One route creates a session from the
   cart, one webhook writes the order, decrements stock and sends the Resend confirmation.
   No PCI scope, no merchant onboarding. Klarna and Swish are available as payment methods
   inside Stripe Checkout in Sweden. Per-transaction fees only. Direct Klarna later if the
   fee difference ever matters.
4. **Deploy the Studio.** `npx sanity deploy` (hosted by Sanity).
5. **Vercel for the site, hosted Supabase for orders.** Replaces the earlier proposal, a
   Cloudflare Tunnel to a self-hosted container. A shop must not go down with a machine at home,
   and every pull request gets a preview. Setup and workflow: `ENVIRONMENTS.md`.

## 3. Phases

| Phase | Scope | Done when |
|---|---|---|
| 16 | Collapse catalog into Sanity: schema (price, compareAt, variants), migrate the 3 products, catalog adapter `lib/catalog` (`getProducts`, `getProduct`, `getCollections`), remove Supabase product tables and the two scripts, fix the defect table above, deploy Studio | Shop renders from Sanity alone, prices correct, collections page works, lint and build clean, Studio reachable |
| 17 | Vercel: project, variables, domain nakenmoto.com, BASE_URL, robots/sitemap verified. Checkout still says "coming soon" | The shop loads on nakenmoto.com with correct prices, and a pull request gets a preview |
| 18 | Stripe Checkout: hosted Supabase project, `orders` migration (Stripe ids instead of `klarna_order_id`), session route, webhook, stock decrement, Resend confirmation, order confirmation page | Test-mode purchase end to end locally creates an order row and an email; then one real purchase in production |
| 19 | Boilerplate extraction: brand tokens in `_variables.scss`, dictionaries, env, README as a template; remove madit.se leftovers (`testimonial`, blog machinery if unused) | A second brand can be stood up by config only |
| later | Evaluate Payload CMS as a single self-hosted stack (see section 4), decided with real traffic numbers | |

Each phase is one session: plan, delegate to `coder`, review, build, commit.

## 4. Boilerplate direction

Two options.

- **Evolve what exists.** Next.js + Sanity (catalog and content) + Postgres (orders) + Stripe +
  Resend on Vercel. Running cost is hosting and the database; Sanity is free until its tier is outgrown.
- **Single self-hosted stack.** Next.js with Payload CMS embedded, Postgres for everything,
  Stripe, Resend. `docker compose up` gives shop, admin UI, localization, media and orders
  with no SaaS besides payment and email. Better boilerplate story, but a CMS-layer rewrite
  that must not happen before the first sale.

The move that keeps both open is the catalog adapter in phase 16: pages depend on
`lib/catalog`, not on GROQ. Components, cart, checkout, i18n and Docker are already
CMS-agnostic, so swapping Sanity for Payload later is contained to one folder.

## 5. Cost picture

| Item | This stack | Shopify Basic |
|---|---|---|
| Platform | 0 (own code, Sanity free tier) | monthly subscription |
| Payments | Stripe per transaction | Shopify Payments per transaction, plus extra fee on third-party gateways |
| Email | Resend free tier | included / apps |
| Hosting | Vercel (plan that allows commercial use) and Supabase (Pro from the first real order, for backups) | included |

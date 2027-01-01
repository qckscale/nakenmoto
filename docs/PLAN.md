# Plan: NakenMoto as a shop that is easy to run

Reviewed 2027-01-01. Replaces the architecture review of 2026-09-06. Goals: a first sale, little
daily work, and the chosen stack: Next.js on Vercel, Sanity, Supabase, Stripe, Resend.
Environments and migrations are in [ENVIRONMENTS.md](ENVIRONMENTS.md).

## 1. One owner per kind of data

| System | Owns | Why |
|---|---|---|
| Sanity | names, texts, images, collections, pages, material and care, size guide, manufacturer | made for content; two languages and images work already |
| Supabase | price, price history, sizes, SKU, stock, orders, withdrawals | bulk edits, transactions, one database for everything that involves money |
| Stripe | payment, refund, receipt | prices are sent from Supabase at checkout; no product catalog in Stripe |
| Resend | order, shipping and withdrawal emails | |

The link is the Sanity document id (`products.sanity_id`). A product without a price is shown as
"not for sale", never hidden. Notion is not part of running the shop: the sync created products
without images and has been paused since 2027-01-01.

## 2. Daily work

| Task | Where |
|---|---|
| New product | write it in Sanity; `npm run products:sync` adds the row in Supabase, inactive, without a price |
| Change one price or stock level | Supabase table editor |
| Change many prices | `npm run prices:export` writes a CSV, edit it in a spreadsheet, `npm run prices:import` shows the difference and asks before it writes |
| Sale | set the sale price; the lowest price of the last 30 days is worked out from the price history |
| New order | an email arrives; the view `orders_to_ship` in Supabase lists what to pack |
| Shipped | fill in the tracking number; the customer gets an email |
| Return or withdrawal | an email arrives; refund in Stripe, which updates the order and the stock |
| Bookkeeping | monthly Stripe payout report |

There is no admin page at launch. Build one when real orders show what is missing.

## 3. Choices for launch

- **Sweden and SEK only**, in Swedish and English. EUR and other countries bring foreign VAT, more
  shipping rates and a second price per product. Today English shows EUR; it will show SEK.
- **Cards, Apple Pay, Google Pay and Klarna** through Stripe Checkout. Swish in Stripe is a private
  preview (checked 2027-01-01): apply for access, but do not wait for it.
- **No cookie banner.** Replace Google Analytics with cookieless statistics. The banner today has no
  way to say no, which is not valid consent.
- **No protective wear.** Clothing sold as protection for riders is personal protective equipment
  with its own certification. Streetwear must not be described as protective.
- **One domain:** `nakenmoto.com`; `nakenmoto.se` redirects to it.

## 4. How an order works

1. The browser sends product id, size and quantity. Never the price.
2. The server reads the price and calls one database function that, in one transaction, creates a
   `pending` order and reserves the stock. If the stock is not there, nothing happens.
3. Stripe Checkout opens, and expires after 30 minutes.
4. The webhook checks the signature. Paid: the order becomes `paid` and the emails are sent.
   Expired or failed: the order is cancelled and the stock goes back.
5. Every event can arrive twice. A status changes only from the expected previous status, and each
   Stripe event id is stored once.

Amounts are integers in öre everywhere. Orders have a readable number (`NM-1001`) and keep their own
copy of name, price and VAT, so later product changes do not alter them.

## 5. What was found

Phases 16 and 17 fixed the findings marked *done*.

Must be fixed before the site is public:

| Finding | Where |
|---|---|
| *Done.* `/api/sanity` runs any query from the browser with the server's token. Nothing uses it: delete it | `app/api/sanity/route.tsx` |
| *Done.* The site reads Sanity with a write token, and may show drafts. The dataset is public: read without a token, published documents only | `lib/sanity/client.ts` |
| *Done.* Locale and slug are pasted into queries; use parameters | `lib/sanity/queries.ts` |
| *Done.* The contact form says "sent" after 0.1 seconds even when sending fails. Input goes unescaped into the email, and there is no rate limit (set it in the Vercel firewall, phase 18) | `ContactForm.tsx`, `app/api/contact/route.tsx` |
| *Done.* Next.js 16.1.6 and other dependencies have known vulnerabilities (`npm audit` 2027-01-01: 1 critical, 8 high). Updates exist for all of them | `package-lock.json` |
| *Done.* Prices are stored in kronor and shown as öre: 1 099 kr is shown as 11 kr | `formatPrice.ts`, `seed.sql` |
| *Done.* If Supabase does not answer, the shop is silently empty | `lib/supabase/products.ts` |
| *Done.* Collection pages pass products without a price into the grid and crash | `collections/[slug]/page.tsx` |
| *Done.* `decrement_stock` is called but does not exist | `lib/supabase/products.ts` |
| Both domains are parked and have no mail server, so `info@`, `hej@` and `hello@` do not receive mail | DNS |

Should be fixed:

| Finding | Where |
|---|---|
| *Done.* The default language is English on the web and Swedish in the Studio | `i18n-config.ts` |
| No canonical or language links, no product data for search engines, no sharing images | `app/[locale]` |
| No tests. Checks on pull requests exist since phase 16 | `.github` |
| An unknown product, page, article or collection shows "not found" but answers with status 200, so search engines keep it (phase 18) | `app/[locale]/**/loading.tsx` |
| The "not found" page and some page titles are in English on Swedish pages; the redirect that adds the language drops the query string (phase 18) | `app/[locale]`, `proxy.ts` |
| Error pages answer with status 200, and some button labels are English on Swedish pages (phase 18) | `app/[locale]`, `components` |
| The collection "Skyddsplagg" mentions CE-approved gear, against the choice in section 3 | Sanity content |
| Much of the code is typed `any`; generate types from Supabase and Sanity | `lib`, `app` |
| Two collections have the slug `street`; four products lack images; the three with images have almost no text | Sanity content |
| *Done.* The seed has a "before" price that was never charged | `seed.sql` |
| *Done.* `testimonial` is left over from another site; `apps/studio/.sanity` is committed. `category` stays, articles use it | `apps/studio` |

## 6. Legal requirements that affect the build

Checked against the legal texts on 2027-01-01 unless marked. This is not legal advice; have the
terms reviewed before launch.

| Requirement | What we build |
|---|---|
| Withdrawal function, required since 2026-06-19 (Distansavtalslagen 2 kap. 10 a §) | A page "Ångra köp", linked in the footer and in the order email. No login and no reason asked. Name and order number, a confirm step, and an email at once with the time it was received |
| The standard withdrawal form before the purchase (2 kap. 2 a §) | Linked from the terms and the checkout |
| Lowest price of the last 30 days next to a reduced price (Prisinformationslagen 7 a §; details in KOVFS 2026:2 from 2027-02-01) | Price history in the database; the earlier price is never typed by hand. To check in the review of the terms: when a sale price is raised during a sale, the price before the sale is still shown as the earlier one |
| Manufacturer's name, postal and electronic address, product identification and warnings in the offer (GPSR, EU 2023/988, article 19) | Fields in Sanity, shown on the product page |
| Fibre composition of textiles shown before the purchase (EU 1007/2011, not re-checked) | Field in Sanity, shown on the product page |
| Company name, address, email, organisation number and VAT number (E-handelslagen 8 §) | Footer and terms |

The page about shipping promises 30 days' return "in original condition with all tags". It must also
describe the 14-day right of withdrawal, which does not depend on tags.

## 7. Phases

Each phase is one or a few small pull requests and ends with something that can be tried.

| Phase | Scope | Done when |
|---|---|---|
| 16 Safe base | Update Next.js and the other vulnerable packages; the code findings in section 5 that concern security, Sanity and the contact form; Swedish as default; checks on every pull request (lint, types, build, migrations on an empty database); clean up content and schemas | No high or critical finding in `npm audit` for the web app, no open route, no token in the site, checks run on a pull request |
| 17 Prices and stock | Öre everywhere, price history, "not for sale", SEK only, read-only access for the public key, `products:sync`, `prices:export`, `prices:import`; product fields for material, care, size guide and manufacturer | Prices are right, a CSV changes ten prices in one go, and a reduced price shows the 30-day price |
| 18 Online | Hosted Supabase, Vercel, domain, mailboxes and sender verification, search engine data, cookieless statistics, Studio deployed. Password protected until phase 20 | The shop works on nakenmoto.com, and mail to and from the domain works |
| 19 Checkout | Everything in section 4, the order emails, `orders_to_ship`, shipping email, refunds, the withdrawal page. Automated tests of price, stock and webhook | In test mode: buy, run out of stock, abandon, refund and withdraw all end correctly |
| 20 Launch | Terms, privacy, shipping and returns texts; product photos and texts; one real purchase and refund; remove the password | A stranger can buy a hoodie |
| Later | Swish, EUR and other countries, admin page, template for more shops | Decided with real orders |

## 8. What the owner needs to do

| By phase | What |
|---|---|
| 18 | A Vercel plan for commercial use (Hobby is for personal or non-commercial use only), a Supabase account, access to DNS, a mailbox for the domain |
| 19 | A Stripe account for the company; apply for Swish; choose a carrier and the shipping price |
| 20 | Company details and terms, photos, materials, sizes and manufacturer for each product |

## 9. Running it

- **Backups:** daily in Supabase Pro from the first real order. Export Sanity once a month.
- **Monitoring:** an outside check of the site, and Stripe's email when a webhook fails.
- **Updates:** automatic pull requests for dependencies, merged when the checks are green.
- **Personal data:** only what an order needs. Order records are kept as long as bookkeeping
  requires; withdrawals and contact messages are deleted when they are settled.

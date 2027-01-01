# NakenMoto

Monorepo for the NakenMoto streetwear webshop — clothing designed for naked bike riders with a Swedish minimalist aesthetic.

## Structure

```
apps/web/       Next.js 16 frontend (App Router, SCSS Modules)
apps/studio/    Sanity CMS studio
scripts/        Tooling (Notion-to-Sanity sync, seed data)
docs/           Plan and environments
```

## Setup

```bash
npm install
cp apps/web/.env.local.example apps/web/.env.local   # fill in values
```

## Environment variables

The following env vars are required in `apps/web/.env.local`:

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_SANITY_PROJECT_ID` | Sanity project ID |
| `NEXT_PUBLIC_SANITY_DATASET` | Sanity dataset (default: `production`) |
| `NEXT_PUBLIC_SANITY_API_VERSION` | Sanity API version |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key. Only the scripts use it until checkout exists (phase 19) |
| `RESEND_API_KEY` | Resend API key (transactional email) |
| `CONTACT_FROM` | Sender of contact form emails, on a domain verified in Resend, e.g. `NakenMoto <web@example.com>` |
| `CONTACT_TO` | The address that receives them (one address) |
| `BASE_URL` | Public origin, used in robots.txt and the sitemap (default `http://localhost:3000`) |
| `NEXT_PUBLIC_GA_ID` | Google Analytics measurement ID (optional) |

For the Notion-to-Sanity sync (GitHub Action secrets):

| Secret | Description |
|--------|-------------|
| `NOTION_API_KEY` | Notion integration token |
| `SANITY_PROJECT_ID` | Sanity project ID |
| `SANITY_DATASET` | Sanity dataset |
| `SANITY_API_TOKEN` | Sanity write token |

## Development

```bash
npm run dev          # Start Next.js dev server (localhost:3000)
npm run build        # Production build
npm run lint         # ESLint
npm run studio:dev   # Start Sanity Studio dev server

npm run products:sync                # Add new Sanity products to the database, and list what is missing
npm run prices:export                # Write all prices to a CSV file for a spreadsheet
npm run prices:import -- file.csv    # Show the difference, ask, and change all prices at once
```

## Deployment

- **Frontend:** Vercel, from `main` (not set up yet)
- **Test environment:** the built site in Docker, `make up`
- **Database:** Supabase; local CLI stack for development, hosted project for production.
  See [docs/ENVIRONMENTS.md](docs/ENVIRONMENTS.md)
- **CMS:** Sanity hosted studio (`npm run studio:deploy`)
- **Content sync from Notion:** paused; the GitHub Action can only be started by hand

## Tech stack

- Next.js 16 (App Router) / TypeScript / SCSS Modules
- Sanity CMS
- Supabase (prices, stock, orders)
- Resend (transactional email)
- Stripe Checkout (planned)

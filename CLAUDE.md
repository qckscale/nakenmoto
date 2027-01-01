@AGENTS.md

# moto-frontend

Next.js frontend for the moto streetwear brand webshop. Copied from madit.se codebase and adapted for a new brand.

## Project overview

A brand-focused webshop called NakenMoto selling moto streetwear and assesories for naked bikes — clothing designed for naked bike / Japanese sportbike riders with a Swedish minimalist aesthetic. Small product catalog, premium brand experience.

**Brand direction:** Japanese wabi-sabi × Scandinavian minimalism. Restraint, whitespace, craft.
**Target customer:** Urban naked bike riders (Kawasaki Z-series, Yamaha MT-series, Honda CB). Style-conscious, not a gear shop customer.

## Tech stack

- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript
- **Styling:** SCSS Modules — no Tailwind, no CSS-in-JS
- **CMS:** Sanity (`apps/studio`): content only
- **Payments:** Stripe Checkout (phase 19)
- **Commerce DB:** Supabase / Postgres: prices, stock, orders
- **Email:** Resend (transactional — order confirmations)

## Repo structure

npm workspaces monorepo. `npm run dev` / `npm run build` / `npm run lint` from the root target
`apps/web`; `npm run studio:dev` targets `apps/studio`.

```
moto/
├── apps/
│   ├── web/                      # Next.js frontend (the site)
│   │   ├── app/                  # App Router
│   │   │   ├── [locale]/         # Localised routes: landing, shop, collections,
│   │   │   │                     #   cart, checkout, news, contact
│   │   │   ├── [...not_found]/   # Catch-all 404
│   │   │   ├── api/              # Route handlers (contact)
│   │   │   ├── globals.scss
│   │   │   ├── robots.tsx
│   │   │   └── sitemap.tsx
│   │   ├── components/           # Shared components
│   │   │   └── ComponentName/
│   │   │       ├── ComponentName.tsx
│   │   │       └── ComponentName.module.scss
│   │   ├── styles/
│   │   │   ├── globals.scss      # Imported once in layout.tsx
│   │   │   ├── _variables.scss   # Colors, spacing, typography tokens
│   │   │   ├── _mixins.scss      # Breakpoints, flex helpers
│   │   │   └── _reset.scss       # Base reset
│   │   ├── lib/
│   │   │   ├── sanity/           # Sanity client, queries
│   │   │   ├── supabase/         # Supabase client, product/order helpers
│   │   │   ├── cart/             # Cart state
│   │   │   └── utils/
│   │   ├── types/                # Shared TypeScript types
│   │   ├── supabase/             # Local Supabase config, migrations, seed
│   │   ├── public/
│   │   │   └── design/           # Figma exports and design references
│   └── studio/                   # Sanity Studio (schemas, config)
├── scripts/                      # Bulk prices (CSV), product sync, Notion→Sanity sync (paused)
└── docs/
    ├── PLAN.md                   # Findings, decisions, phases
    └── ENVIRONMENTS.md           # Vercel, Supabase, migrations
```

## Styling conventions

- **Always use SCSS Modules** — one `.module.scss` file per component
- Global design tokens live in `styles/_variables.scss`, import with `@use`
- No inline styles unless absolutely necessary
- Mobile-first breakpoints defined in `_mixins.scss`

```scss
// In component modules
@use "../../styles/variables" as *;
@use "../../styles/mixins" as *;

.hero {
  background: $color-background;
  padding: $spacing-xl;

  @include breakpoint(md) {
    padding: $spacing-2xl;
  }
}
```

## Component conventions

- One component per folder, co-located with its SCSS module
- Named exports for components, default export at bottom
- Props typed inline or in `types/` if shared
- Sanity data fetched at page level (server components), passed down as props

## Sanity integration

- Studio lives in this monorepo at `apps/studio` (schemas, config)
- Client configured in `apps/web/lib/sanity/client.ts`
- Pages read products through `apps/web/lib/catalog.ts`, which joins Sanity and Supabase
- GROQ queries in `apps/web/lib/sanity/queries.ts`
- Types manually maintained in `apps/web/types/`

## Checkout (planned, phase 19)

Stripe Checkout. The flow, and the rules for price, stock and webhooks, are in `docs/PLAN.md`,
section 4. Amounts are integers in öre.

## Environment variables

```env
# Sanity
NEXT_PUBLIC_SANITY_PROJECT_ID=
NEXT_PUBLIC_SANITY_DATASET=

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Resend
RESEND_API_KEY=
CONTACT_FROM=
CONTACT_TO=
```

## Design references

Figma exports stored in `public/design/`. Key pages:

- Landing / brand page
- Product listing
- Product detail
- Cart drawer
- Checkout

Reference brands for aesthetic: Axel Arigato, Our Legacy, Aime Leon Dore.

## Key pages to build

1. **Landing** — brand statement, hero, featured products
2. **Shop** — product grid, minimal filters
3. **Product detail** — images, description, size/variant picker, add to cart
4. **Cart** — slide-out drawer, persisted in localStorage
5. **Checkout** — redirect to Stripe Checkout
6. **Order confirmation** — success state + trigger confirmation email

## Commands

```bash
npm run dev       # Start dev server (localhost:3000) — targets apps/web
npm run build     # Production build — targets apps/web
npm run lint      # ESLint — targets apps/web
```

## Deployment

- Production is Vercel, from `main`. Not set up yet: phase 18 in `docs/PLAN.md`.
- `make up` builds this checkout into the test environment in Docker (`docker-compose.yml`).
- The Supabase stack in Docker is for local development and testing only. Production gets its own
  hosted project, and the schema moves there only through `apps/web/supabase/migrations`.
- Environments, migrations and keys: `docs/ENVIRONMENTS.md`.

## Workflow

- **One phase at a time.** Never batch multiple phases in a single session.
- After completing a phase: run `npm run build` to verify, then commit.
- Clear context between phases.
- Plan the next phase before executing.
- Always maintain good git hygiene: test before committing, meaningful commit messages.

**Orchestrator and coder.** The main session is the orchestrator: it plans the work, splits it
into scoped tasks, reviews what comes back, and is the only one that commits. All implementation
goes to the `coder` subagent defined in `.claude/agents/coder.md` (Claude Opus 5, high effort) —
one task per agent invocation, each with an explicit list of owned files and acceptance criteria.
The coder stays inside its owned files, runs the relevant checks, and reports; it never commits.
Remember that `npm run build` from the repository root targets `apps/web`.

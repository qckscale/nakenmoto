# Environments: Vercel and Supabase

Decided 2027-01-01. The site runs on Vercel. Docker is for development and testing only: the
Supabase stack, and a test copy of the built site next to it. Production has its own hosted
Supabase project.

| | Local | Preview | Production |
|---|---|---|---|
| Used for | building and testing features | looking at a pull request | the shop |
| Site | `npm run dev` | Vercel, one URL per pull request | Vercel, from `main`, `nakenmoto.com` |
| Supabase | CLI stack in Docker (`apps/web/supabase`) | production, public key: reads products and prices only | hosted project |
| Stripe (phase 19) | test mode, webhooks through the Stripe CLI | none | live mode |
| Data | `seed.sql` and test orders, can be wiped at any time | real prices, no orders | real orders |

Rules:

1. Production secret keys exist only in Vercel's *Production* environment. They are never in
   `.env.local`, and never in Vercel's *Preview* environment. Preview gets the public
   (publishable) key, which can read the view `catalog` (what the shop shows) and nothing else.
2. The schema changes only through files in `apps/web/supabase/migrations`. Nothing is edited by
   hand in the production dashboard.
3. Data never moves between local and production. `seed.sql` is for local use only.

Checkout is tested locally and is switched off in previews. If that stops being enough, add a second
hosted project for staging and give its keys to Preview.

## The test environment in Docker

The built site in one container, against the local Supabase stack. Use it to try a branch on a phone
or on another computer before it is merged.

```bash
make up       # build this checkout and replace the container
make health   # is it up?
make logs
```

- It shows whatever is checked out. Apply new migrations to the local database first
  (`supabase migration up` keeps the data; `supabase db reset` starts over from the seed).
- `.env` holds `MOTO_*` settings (address, port, Supabase URL). `docker-compose.override.yml` holds
  other settings for one machine. Neither is in git.
- It is never reachable from the internet and never gets production keys.

## From feature to production

1. Start the local stack from `apps/web`: `supabase start`.
2. Add a migration: `supabase migration new <name>`, and write the SQL.
3. Rebuild the local database from nothing: `supabase db reset`. This wipes local data, replays
   every migration and loads `seed.sql`. It proves that the migrations work on an empty database.
4. Test the feature with `npm run dev`, or in the test environment. Then open a pull request. Vercel builds a preview.
5. Before the merge, apply the migration to production:

   ```bash
   supabase db push --remote --dry-run   # list what would run
   supabase db push --remote             # run it
   ```

   Without `--remote`, CLI 3.x targets the local database. Check `supabase db push --help` if the
   installed version differs. Never pass `--include-seed` here.
6. Merge. Vercel deploys `main`.

The migration goes first, so it must work with the code that is still live: add tables and columns
in one release, and remove old ones in a later release, when nothing reads them.

To roll back the site, promote the previous deployment in Vercel. The database is not rolled
back; fix it with a new migration.

## Setting up production (once)

Supabase:

- [ ] Create the project in an EU region.
- [ ] Do this after phase 17, so that production starts with the right price and stock tables.
- [ ] `supabase login` and `supabase link --project-ref <ref>` from `apps/web`.
- [ ] `supabase db push --remote --dry-run`, then without `--dry-run`.
- [ ] Choose the plan. Free projects are paused after one week of inactivity, and daily backups
      start with Pro (25 USD per month, checked 2027-01-01). Use Pro from the first real order:
      a paused database loses orders, and orders are accounting records.

Vercel:

- [ ] Import the repository with root directory `apps/web`. The lockfile is in the repository root.
- [ ] Use a plan for commercial use. Hobby is for personal or non-commercial use only.
- [ ] Production variables: the ones listed in the README, plus `BASE_URL=https://nakenmoto.com`.
- [ ] Preview variables: Sanity, the Supabase URL and the Supabase public key. No secret keys.
- [ ] Domain `nakenmoto.com`.

`SUPABASE_SERVICE_ROLE_KEY` bypasses row level security. It is read on the server only and must
never get a `NEXT_PUBLIC_` name.

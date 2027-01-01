# Environments: Vercel and Supabase

Decided 2027-01-01. The site runs on Vercel. The Supabase stack in Docker is for local
development and testing only; production has its own hosted Supabase project.

| | Local | Preview | Production |
|---|---|---|---|
| Used for | building and testing features | looking at a pull request | the shop |
| Site | `npm run dev` | Vercel, one URL per pull request | Vercel, from `main`, `nakenmoto.com` |
| Supabase | CLI stack in Docker (`apps/web/supabase`) | none | hosted project |
| Stripe (phase 18) | test mode, webhooks through the Stripe CLI | none | live mode |
| Data | `seed.sql` and test orders, can be wiped at any time | none | real orders |

Rules:

1. Production keys exist only in Vercel's *Production* environment. They are never in
   `.env.local`, and never in Vercel's *Preview* environment.
2. The schema changes only through files in `apps/web/supabase/migrations`. Nothing is edited by
   hand in the production dashboard.
3. Data never moves between local and production. `seed.sql` is for local use only.

Checkout is tested locally, so previews need no database. If that stops being enough, add a second
hosted project for staging and give its keys to Preview.

## From feature to production

1. Start the local stack from `apps/web`: `supabase start`.
2. Add a migration: `supabase migration new <name>`, and write the SQL.
3. Rebuild the local database from nothing: `supabase db reset`. This wipes local data, replays
   every migration and loads `seed.sql`. It proves that the migrations work on an empty database.
4. Test the feature locally, then open a pull request. Vercel builds a preview.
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
- [ ] Do this after phase 16, so that the product tables are never created in production.
- [ ] `supabase login` and `supabase link --project-ref <ref>` from `apps/web`.
- [ ] `supabase db push --remote --dry-run`, then without `--dry-run`.
- [ ] Choose the plan. Free projects are paused after one week of inactivity, and daily backups
      start with Pro (25 USD per month, checked 2027-01-01). Use Pro from the first real order:
      a paused database loses orders, and orders are accounting records.

Vercel:

- [ ] Import the repository with root directory `apps/web`. The lockfile is in the repository root.
- [ ] Check that the plan allows commercial use before launch.
- [ ] Production variables: the ones listed in the README, plus `BASE_URL=https://nakenmoto.com`.
- [ ] Preview variables: the Sanity ones only.
- [ ] Domain `nakenmoto.com`.

`SUPABASE_SERVICE_ROLE_KEY` bypasses row level security. It is read on the server only and must
never get a `NEXT_PUBLIC_` name.

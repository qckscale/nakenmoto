# NakenMoto Studio

Sanity Studio for the shop's content: products, collections, articles, pages and settings, in
Swedish and English. Prices, sizes and stock are not here; they are in Supabase
(`docs/PLAN.md`, section 1).

Run from the repository root:

```bash
npm run studio:dev      # http://localhost:3333
npm run studio:lint
npm run studio:build
npm run studio:deploy   # publishes the Studio; needs a Sanity login
```

- The Studio edits the `production` dataset, also when it runs locally. Set
  `SANITY_STUDIO_DATASET` to use another dataset.
- Document types are in `schemas/` and are registered in `schemas/index.ts`; the menu is in
  `sanity.config.ts`. The web app's queries are in `apps/web/lib/sanity/queries.ts`: change both
  when a field is renamed or removed.
- Swedish is the default language (`sanity.constants.ts`). Slugs are generated from the Swedish
  text and must be unique within their document type.
- Dependencies are locked by `package-lock.json` in the repository root.

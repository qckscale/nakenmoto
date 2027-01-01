import { connectDatabase, fetchSanityProducts, run, type Product } from "./connections";

// npm run products:sync [-- --dry-run]
//
// Adds published Sanity products that the database lacks, inactive and without a price, and then
// lists what is left to do. Never changes or deletes existing rows.

function list(title: string, items: string[]) {
  console.log(`\n${title}: ${items.length}`);
  for (const item of items) console.log(`  ${item}`);
}

run(async () => {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--dry-run")) {
    throw new Error("Usage: npm run products:sync [-- --dry-run]");
  }
  const dryRun = args.includes("--dry-run");

  const database = connectDatabase();
  const [existing, sanityProducts] = await Promise.all([database.products(), fetchSanityProducts()]);
  const existingIds = new Set(existing.map((p) => p.sanity_id));
  const missing = sanityProducts.filter((p) => !existingIds.has(p._id));
  const label = (p: { _id: string; name: string | null }) => `${p.name || "(no name)"}  ${p._id}`;

  list(dryRun ? "Would add" : "To add", missing.map(label));
  if (missing.length > 0 && !dryRun) {
    if (!(await database.confirmWrite(`\nAdd ${missing.length} products?`, true))) {
      throw new Error("Nothing was changed.");
    }
    console.log(`Added ${await database.addProducts(missing.map((p) => p._id))}.`);
  }

  // In a dry run the missing products are counted as they would be once added.
  const added = missing.map(
    (p): Product => ({
      sanity_id: p._id,
      regular_price_ore: null,
      sale_price_ore: null,
      active: false,
      product_variants: [],
    })
  );
  const rows = new Map([...existing, ...added].map((row) => [row.sanity_id, row]));
  const where = (test: (row: Product) => boolean) =>
    sanityProducts.filter((p) => test(rows.get(p._id)!)).map(label);

  console.log(`\nPublished in Sanity: ${sanityProducts.length}`);
  list("Without a price (not for sale)", where((row) => row.regular_price_ore === null));
  list("Without images", sanityProducts.filter((p) => !p.images).map(label));
  list("Without sizes", where((row) => row.product_variants.length === 0));
  list("Inactive", where((row) => !row.active));

  const sanityIds = new Set(sanityProducts.map((p) => p._id));
  list(
    "In the database, but no longer published in Sanity",
    existing.filter((row) => !sanityIds.has(row.sanity_id)).map((row) => row.sanity_id)
  );
});

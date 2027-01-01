import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { connectDatabase, fetchSanityProducts, run } from "./connections";
import { formatCsv } from "./csv";
import { formatKronor } from "./money";

// npm run prices:export [-- file.csv]
//
// Writes every product in the database with its prices in kronor. Edit the file in a spreadsheet
// and read it back with prices:import. An empty regular price means "not for sale".

run(async () => {
  const args = process.argv.slice(2);
  if (args.length > 1 || args[0]?.startsWith("-")) {
    throw new Error("Usage: npm run prices:export [-- file.csv]");
  }
  // npm runs scripts in the repository root. INIT_CWD is where the command was typed.
  const file = resolve(
    process.env.INIT_CWD ?? ".",
    args[0] ?? `prices-${new Date().toISOString().slice(0, 10)}.csv`
  );

  const database = connectDatabase();
  const [products, sanityProducts] = await Promise.all([database.products(), fetchSanityProducts()]);
  const names = new Map(sanityProducts.map((p) => [p._id, p.name ?? ""]));

  const rows = products
    .map((p) => ({ ...p, name: names.get(p.sanity_id) ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name, "sv") || a.sanity_id.localeCompare(b.sanity_id));

  const csv = formatCsv([
    ["sanity_id", "name", "regular_price", "sale_price"],
    ...rows.map((p) => [
      p.sanity_id,
      p.name,
      formatKronor(p.regular_price_ore),
      formatKronor(p.sale_price_ore),
    ]),
  ]);

  try {
    await writeFile(file, csv, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    throw new Error(`${file} already exists. Delete it or choose another name`);
  }
  console.log(`Wrote ${rows.length} products to ${file}`);

  const known = new Set(products.map((p) => p.sanity_id));
  const missing = sanityProducts.filter((p) => !known.has(p._id)).length;
  if (missing > 0) {
    console.log(`${missing} products in Sanity are not in the database yet: npm run products:sync`);
  }
});

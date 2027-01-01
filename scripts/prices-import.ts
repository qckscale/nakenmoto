import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { connectDatabase, fetchSanityProducts, run, type PriceRow } from "./connections";
import { decodeCsv, parseCsv } from "./csv";
import { formatKronor, parseKronor } from "./money";

// npm run prices:import -- file.csv [--yes]
//
// Checks the whole file, shows what would change, asks, and then changes everything or nothing.
// Products that are not in the file keep their prices. --yes skips the question, but only on a
// local database.

const COLUMNS = ["sanity_id", "regular_price", "sale_price"] as const;

function readPrices(text: string, knownIds: Set<string>): { rows: PriceRow[]; errors: string[] } {
  const [header, ...lines] = parseCsv(text);
  if (!header) throw new Error("The file is empty");

  const titles = header.cells.map((cell) => cell.trim().toLowerCase());
  const problems = COLUMNS.flatMap((column) => {
    const count = titles.filter((title) => title === column).length;
    if (count === 1) return [];
    return [`Line ${header.line}: the column ${column} ${count === 0 ? "is missing" : "occurs twice"}`];
  });
  if (problems.length > 0) return { rows: [], errors: problems };

  const errors: string[] = [];
  const rows: PriceRow[] = [];
  const firstLine = new Map<string, number>();

  for (const { line, cells } of lines) {
    const fail = (message: string) => errors.push(`Line ${line}: ${message}`);

    if (cells.length !== titles.length) {
      fail(`${cells.length} columns instead of ${titles.length}`);
      continue;
    }
    const cell = (column: (typeof COLUMNS)[number]) => cells[titles.indexOf(column)];
    const price = (column: "regular_price" | "sale_price") => {
      try {
        return parseKronor(cell(column));
      } catch (error) {
        fail(`${column}: ${(error as Error).message}`);
        return undefined;
      }
    };

    const sanity_id = cell("sanity_id").trim();
    if (sanity_id === "") {
      fail("sanity_id is empty");
    } else if (firstLine.has(sanity_id)) {
      fail(`${sanity_id} is already on line ${firstLine.get(sanity_id)}`);
    } else {
      firstLine.set(sanity_id, line);
      if (!knownIds.has(sanity_id)) {
        fail(`${sanity_id} is not in the database. New product? Run npm run products:sync first`);
      }
    }

    const regular_price_ore = price("regular_price");
    const sale_price_ore = price("sale_price");
    if (regular_price_ore === undefined || sale_price_ore === undefined) continue;
    if (sale_price_ore !== null && regular_price_ore === null) {
      fail("a sale price needs a regular price");
    } else if (sale_price_ore !== null && sale_price_ore >= regular_price_ore!) {
      fail("the sale price must be lower than the regular price");
    }
    rows.push({ sanity_id, regular_price_ore, sale_price_ore });
  }

  return { rows, errors };
}

/** Changed by more than half of what it was. */
function isLargeChange(before: number | null, after: number | null): boolean {
  return before !== null && after !== null && Math.abs(after - before) * 2 > before;
}

const charged = (row: PriceRow) => row.sale_price_ore ?? row.regular_price_ore;

run(async () => {
  const args = process.argv.slice(2);
  const files = args.filter((arg) => !arg.startsWith("-"));
  if (files.length !== 1 || args.some((arg) => arg.startsWith("-") && arg !== "--yes")) {
    throw new Error("Usage: npm run prices:import -- file.csv [--yes]");
  }
  // npm runs scripts in the repository root. INIT_CWD is where the command was typed.
  const text = decodeCsv(await readFile(resolve(process.env.INIT_CWD ?? ".", files[0])));

  const database = connectDatabase();
  const [products, sanityProducts] = await Promise.all([database.products(), fetchSanityProducts()]);
  const current = new Map(products.map((p) => [p.sanity_id, p]));
  const names = new Map(sanityProducts.map((p) => [p._id, p.name]));

  const { rows, errors } = readPrices(text, new Set(current.keys()));
  if (errors.length > 0) {
    throw new Error(`${errors.join("\n")}\n\nErrors: ${errors.length}. Nothing was changed.`);
  }

  const changes = rows.filter((row) => {
    const before = current.get(row.sanity_id)!;
    return (
      row.regular_price_ore !== before.regular_price_ore || row.sale_price_ore !== before.sale_price_ore
    );
  });
  console.log(`Products in the file: ${rows.length} of ${products.length}. To change: ${changes.length}.`);
  if (changes.length === 0) return;

  const show = (ore: number | null, none: string) => (ore === null ? none : `${formatKronor(ore)} kr`);
  const warnings: string[] = [];

  for (const row of changes) {
    const before = current.get(row.sanity_id)!;
    const name = names.get(row.sanity_id) || row.sanity_id;
    console.log(`\n${name}${before.active ? "" : " (inactive)"}`);
    if (row.regular_price_ore !== before.regular_price_ore) {
      console.log(
        `  regular  ${show(before.regular_price_ore, "not for sale")} → ${show(row.regular_price_ore, "not for sale")}`
      );
    }
    if (row.sale_price_ore !== before.sale_price_ore) {
      console.log(
        `  sale     ${show(before.sale_price_ore, "no sale")} → ${show(row.sale_price_ore, "no sale")}`
      );
    }

    if (isLargeChange(before.regular_price_ore, row.regular_price_ore)) {
      warnings.push(
        `${name}: regular ${show(before.regular_price_ore, "")} → ${show(row.regular_price_ore, "")}`
      );
    } else if (isLargeChange(charged(before), charged(row))) {
      warnings.push(`${name}: the customer pays ${show(charged(before), "")} → ${show(charged(row), "")}`);
    }
  }

  if (warnings.length > 0) {
    console.log(`\nWARNING: changed by more than 50 %, check for typing errors:`);
    for (const warning of warnings) console.log(`  ! ${warning}`);
  }

  console.log("");
  if (!(await database.confirmWrite(`Change ${changes.length} products?`, args.includes("--yes")))) {
    throw new Error("Nothing was changed.");
  }
  console.log(`Changed ${await database.importPrices(changes)} products.`);
});

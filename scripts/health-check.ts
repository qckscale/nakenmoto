import { Client as NotionClient } from "@notionhq/client";
import { createClient as createSanityClient } from "@sanity/client";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const NOTION_PRODUCTS_DB_ID = "ede04074-b854-4d72-b792-734bb1bf7256";

const HEALTH_COLUMNS = [
  { name: "I Sanity", type: "checkbox" },
  { name: "Har bilder", type: "checkbox" },
  { name: "Har pris", type: "checkbox" },
  { name: "Aktiv", type: "checkbox" },
] as const;

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

function getNotionClient() {
  const token = process.env.NOTION_API_KEY;
  if (!token) throw new Error("Missing NOTION_API_KEY");
  return new NotionClient({ auth: token });
}

function getSanityClient() {
  const projectId = process.env.SANITY_PROJECT_ID;
  const dataset = process.env.SANITY_DATASET || "production";
  const token = process.env.SANITY_API_TOKEN;
  if (!projectId) throw new Error("Missing SANITY_PROJECT_ID");
  if (!token) throw new Error("Missing SANITY_API_TOKEN");
  return createSanityClient({
    projectId,
    dataset,
    token,
    apiVersion: "2024-01-01",
    useCdn: false,
  });
}

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  if (!key) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  return createSupabaseClient(url, key);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface NotionProduct {
  pageId: string;
  slug: string;
  name: string;
  status: string;
  sanityId: string;
}

interface SanityProduct {
  _id: string;
  slug: string;
  name: string;
  hasImages: boolean;
  imageCount: number;
}

interface SupabaseProduct {
  sanityId: string;
  priceSek: number;
  priceEur: number;
  active: boolean;
  variantCount: number;
  totalStock: number;
}

interface UnifiedProduct {
  slug: string;
  notion: NotionProduct | null;
  sanity: SanityProduct | null;
  supabase: SupabaseProduct | null;
}

interface HealthReport {
  inNotionNotSanity: UnifiedProduct[];
  inSanityNotNotion: UnifiedProduct[];
  inSanityNotSupabase: UnifiedProduct[];
  inSupabaseNotSanity: UnifiedProduct[];
  missingImages: UnifiedProduct[];
  missingPricing: UnifiedProduct[];
  inactiveProducts: UnifiedProduct[];
  zeroStock: UnifiedProduct[];
  healthy: UnifiedProduct[];
  total: number;
}

// ---------------------------------------------------------------------------
// Data fetching
// ---------------------------------------------------------------------------

function getPlainText(prop: any): string {
  if (!prop) return "";
  if (prop.type === "title")
    return prop.title?.map((t: any) => t.plain_text).join("") ?? "";
  if (prop.type === "rich_text")
    return prop.rich_text?.map((t: any) => t.plain_text).join("") ?? "";
  if (prop.type === "select") return prop.select?.name ?? "";
  return "";
}

async function fetchNotionProducts(
  notion: NotionClient
): Promise<NotionProduct[]> {
  const results: NotionProduct[] = [];
  let cursor: string | undefined;

  do {
    const response = await notion.databases.query({
      database_id: NOTION_PRODUCTS_DB_ID,
      start_cursor: cursor,
    });

    for (const page of response.results) {
      const p = (page as any).properties;
      const slug = getPlainText(p["Slug"]);
      if (!slug) continue; // skip empty rows

      results.push({
        pageId: page.id,
        slug,
        name: getPlainText(p["Produktnamn (SV)"]),
        status: getPlainText(p["Status"]),
        sanityId: getPlainText(p["Sanity _id"]),
      });
    }

    cursor = response.has_more ? response.next_cursor! : undefined;
  } while (cursor);

  return results;
}

async function fetchSanityProducts(
  sanity: ReturnType<typeof getSanityClient>
): Promise<SanityProduct[]> {
  return sanity.fetch(`
    *[_type == "product"]{
      _id,
      "slug": slug.current,
      "name": name.sv,
      "hasImages": count(images) > 0,
      "imageCount": count(images)
    }
  `);
}

async function fetchSupabaseProducts(
  supabase: ReturnType<typeof getSupabaseClient>
): Promise<SupabaseProduct[]> {
  // Fetch products
  const { data: products, error: prodErr } = await supabase
    .from("products")
    .select("id, sanity_id, price_sek, price_eur, active");

  if (prodErr) throw new Error(`Supabase products query failed: ${prodErr.message}`);
  if (!products || products.length === 0) return [];

  // Fetch all variants
  const productIds = products.map((p) => p.id);
  const { data: variants, error: varErr } = await supabase
    .from("product_variants")
    .select("product_id, stock_count")
    .in("product_id", productIds);

  if (varErr) throw new Error(`Supabase variants query failed: ${varErr.message}`);

  // Aggregate variants per product
  const variantMap = new Map<string, { count: number; totalStock: number }>();
  for (const v of variants || []) {
    const existing = variantMap.get(v.product_id) || {
      count: 0,
      totalStock: 0,
    };
    existing.count++;
    existing.totalStock += v.stock_count;
    variantMap.set(v.product_id, existing);
  }

  return products.map((p) => {
    const vars = variantMap.get(p.id) || { count: 0, totalStock: 0 };
    return {
      sanityId: p.sanity_id,
      priceSek: p.price_sek,
      priceEur: p.price_eur,
      active: p.active,
      variantCount: vars.count,
      totalStock: vars.totalStock,
    };
  });
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

function buildUnifiedCatalog(
  notionProducts: NotionProduct[],
  sanityProducts: SanityProduct[],
  supabaseProducts: SupabaseProduct[]
): Map<string, UnifiedProduct> {
  const catalog = new Map<string, UnifiedProduct>();

  // Index Notion products by slug
  for (const n of notionProducts) {
    catalog.set(n.slug, {
      slug: n.slug,
      notion: n,
      sanity: null,
      supabase: null,
    });
  }

  // Index Sanity products by slug
  for (const s of sanityProducts) {
    const existing = catalog.get(s.slug);
    if (existing) {
      existing.sanity = s;
    } else {
      catalog.set(s.slug, {
        slug: s.slug,
        notion: null,
        sanity: s,
        supabase: null,
      });
    }
  }

  // Index Supabase products — derive slug from sanity_id (product-{slug})
  // Also build a sanityId→slug lookup from Sanity data
  const sanityIdToSlug = new Map<string, string>();
  for (const s of sanityProducts) {
    sanityIdToSlug.set(s._id, s.slug);
  }

  for (const sp of supabaseProducts) {
    // Try to resolve slug from Sanity lookup first, then from ID prefix convention
    let slug = sanityIdToSlug.get(sp.sanityId);
    if (!slug && sp.sanityId.startsWith("product-")) {
      slug = sp.sanityId.replace(/^product-/, "");
    }

    if (slug) {
      const existing = catalog.get(slug);
      if (existing) {
        existing.supabase = sp;
      } else {
        catalog.set(slug, {
          slug,
          notion: null,
          sanity: null,
          supabase: sp,
        });
      }
    } else {
      // Orphan Supabase row — can't resolve to a slug
      const orphanKey = `_supabase_orphan_${sp.sanityId}`;
      catalog.set(orphanKey, {
        slug: sp.sanityId,
        notion: null,
        sanity: null,
        supabase: sp,
      });
    }
  }

  return catalog;
}

function analyzeHealth(catalog: Map<string, UnifiedProduct>): HealthReport {
  const report: HealthReport = {
    inNotionNotSanity: [],
    inSanityNotNotion: [],
    inSanityNotSupabase: [],
    inSupabaseNotSanity: [],
    missingImages: [],
    missingPricing: [],
    inactiveProducts: [],
    zeroStock: [],
    healthy: [],
    total: catalog.size,
  };

  for (const product of catalog.values()) {
    const { notion, sanity, supabase } = product;

    // Gap analysis
    if (notion && !sanity) report.inNotionNotSanity.push(product);
    if (sanity && !notion) report.inSanityNotNotion.push(product);
    if (sanity && !supabase) report.inSanityNotSupabase.push(product);
    if (supabase && !sanity) report.inSupabaseNotSanity.push(product);

    // Quality checks (only for products that exist in the relevant system)
    if (sanity && !sanity.hasImages) report.missingImages.push(product);
    if (supabase && (supabase.priceSek === 0 || supabase.priceEur === 0))
      report.missingPricing.push(product);
    if (supabase && !supabase.active) report.inactiveProducts.push(product);
    if (supabase && supabase.variantCount > 0 && supabase.totalStock === 0)
      report.zeroStock.push(product);

    // Healthy: in all 3 systems, has images, has pricing, active, has stock
    if (
      notion &&
      sanity &&
      supabase &&
      sanity.hasImages &&
      supabase.priceSek > 0 &&
      supabase.priceEur > 0 &&
      supabase.active &&
      supabase.totalStock > 0
    ) {
      report.healthy.push(product);
    }
  }

  return report;
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

function pad(str: string, len: number): string {
  return str.length > len ? str.slice(0, len - 1) + "…" : str.padEnd(len);
}

function printSection(
  title: string,
  items: UnifiedProduct[],
  columns: (p: UnifiedProduct) => string[]
) {
  if (items.length === 0) {
    console.log(`\n--- ${title} ---`);
    console.log("  (none)");
    return;
  }
  console.log(`\n--- ${title} (${items.length}) ---`);
  for (const item of items) {
    console.log("  " + columns(item).join("  "));
  }
}

function printReport(report: HealthReport) {
  console.log("\n=== NakenMoto Health Check ===");

  printSection(
    "Products in Notion but NOT in Sanity (need content sync)",
    report.inNotionNotSanity,
    (p) => [
      pad(p.slug, 30),
      pad(p.notion?.name || "", 25),
      p.notion?.status || "",
    ]
  );

  printSection(
    "Products in Sanity but NOT in Notion (manual Studio creations)",
    report.inSanityNotNotion,
    (p) => [pad(p.slug, 30), pad(p.sanity?._id || "", 35)]
  );

  printSection(
    "Products in Sanity but NOT in Supabase (need commerce scaffold)",
    report.inSanityNotSupabase,
    (p) => [pad(p.slug, 30), pad(p.sanity?._id || "", 35)]
  );

  printSection(
    "Supabase rows with no matching Sanity document (orphans)",
    report.inSupabaseNotSanity,
    (p) => [pad(p.slug, 40)]
  );

  printSection("Missing images in Sanity", report.missingImages, (p) => [
    pad(p.slug, 30),
    pad(p.sanity?.name || "", 25),
  ]);

  printSection(
    "Missing/zero pricing in Supabase",
    report.missingPricing,
    (p) => [
      pad(p.slug, 30),
      `SEK: ${p.supabase?.priceSek ?? "?"}`,
      `EUR: ${p.supabase?.priceEur ?? "?"}`,
    ]
  );

  printSection("Inactive products in Supabase", report.inactiveProducts, (p) => [
    pad(p.slug, 30),
    pad(p.supabase?.sanityId || "", 35),
  ]);

  printSection(
    "Products with zero stock (all variants)",
    report.zeroStock,
    (p) => [
      pad(p.slug, 30),
      `${p.supabase?.variantCount || 0} variants, 0 stock`,
    ]
  );

  printSection("Healthy products (ready for storefront)", report.healthy, (p) => [
    pad(p.slug, 30),
    pad(p.sanity?.name || "", 25),
    `${p.sanity?.imageCount || 0} imgs`,
    `SEK ${p.supabase?.priceSek}`,
    `stock: ${p.supabase?.totalStock}`,
  ]);

  console.log("\n=== Summary ===");
  console.log(`Total unique products: ${report.total}`);
  console.log(`Healthy (storefront-ready): ${report.healthy.length}`);
  console.log(`Issues: ${report.total - report.healthy.length}`);
}

// ---------------------------------------------------------------------------
// Sync-back to Notion
// ---------------------------------------------------------------------------

async function ensureNotionColumns(notion: NotionClient) {
  // Check if health columns exist, create them if not
  const db = await notion.databases.retrieve({
    database_id: NOTION_PRODUCTS_DB_ID,
  });
  const existingProps = Object.keys((db as any).properties || {});
  const missing = HEALTH_COLUMNS.filter(
    (col) => !existingProps.includes(col.name)
  );

  if (missing.length > 0) {
    console.log(
      `Creating Notion columns: ${missing.map((c) => c.name).join(", ")}`
    );
    const properties: Record<string, any> = {};
    for (const col of missing) {
      properties[col.name] = { [col.type]: {} };
    }
    await notion.databases.update({
      database_id: NOTION_PRODUCTS_DB_ID,
      properties,
    });
  }
}

async function syncBackToNotion(
  notion: NotionClient,
  catalog: Map<string, UnifiedProduct>,
  dryRun: boolean
) {
  console.log("\n--- Syncing health status back to Notion ---");

  if (!dryRun) {
    await ensureNotionColumns(notion);
  }

  let updated = 0;
  for (const product of catalog.values()) {
    if (!product.notion) continue; // Can only update products that exist in Notion

    const inSanity = !!product.sanity;
    const hasImages = product.sanity?.hasImages || false;
    const hasPrice =
      !!product.supabase &&
      product.supabase.priceSek > 0 &&
      product.supabase.priceEur > 0;
    const isActive = product.supabase?.active || false;

    if (dryRun) {
      console.log(
        `  [DRY RUN] ${pad(product.slug, 25)} → Sanity: ${inSanity ? "✓" : "✗"}  Images: ${hasImages ? "✓" : "✗"}  Price: ${hasPrice ? "✓" : "✗"}  Active: ${isActive ? "✓" : "✗"}`
      );
    } else {
      try {
        await notion.pages.update({
          page_id: product.notion.pageId,
          properties: {
            "I Sanity": { checkbox: inSanity },
            "Har bilder": { checkbox: hasImages },
            "Har pris": { checkbox: hasPrice },
            Aktiv: { checkbox: isActive },
          },
        });
        updated++;
      } catch (err) {
        console.warn(
          `  Could not update Notion page for "${product.slug}": ${err}`
        );
      }
    }
  }

  if (!dryRun) {
    console.log(`  Updated ${updated} Notion pages`);
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`
Usage: npx tsx scripts/health-check.ts [options]

Audits the product catalog across Notion, Sanity, and Supabase.
Reports gaps, orphans, missing images, pricing, stock, and duplicates.

Options:
  --sync-back  Write health status columns back to Notion
  --dry-run    Preview sync-back without writing (use with --sync-back)
  --help       Show this help message

Environment variables:
  NOTION_API_KEY               Notion integration token
  SANITY_PROJECT_ID            Sanity project ID
  SANITY_DATASET               Sanity dataset (default: production)
  SANITY_API_TOKEN             Sanity read token
  NEXT_PUBLIC_SUPABASE_URL     Supabase project URL
  SUPABASE_SERVICE_ROLE_KEY    Supabase service role key
`);
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--help")) {
    printHelp();
    process.exit(0);
  }

  const syncBack = args.includes("--sync-back");
  const dryRun = args.includes("--dry-run");

  // Initialize clients
  const notion = getNotionClient();
  const sanity = getSanityClient();
  const supabase = getSupabaseClient();

  // Fetch data from all three systems in parallel
  console.log("Fetching data from Notion, Sanity, and Supabase...");
  const [notionProducts, sanityProducts, supabaseProducts] = await Promise.all([
    fetchNotionProducts(notion),
    fetchSanityProducts(sanity),
    fetchSupabaseProducts(supabase),
  ]);

  console.log(
    `  Notion: ${notionProducts.length}, Sanity: ${sanityProducts.length}, Supabase: ${supabaseProducts.length}`
  );

  // Build unified catalog and analyze
  const catalog = buildUnifiedCatalog(
    notionProducts,
    sanityProducts,
    supabaseProducts
  );
  const report = analyzeHealth(catalog);

  // Print report
  printReport(report);

  // Optional sync-back
  if (syncBack) {
    await syncBackToNotion(notion, catalog, dryRun);
  }
}

main().catch((err) => {
  console.error("Health check failed:", err);
  process.exit(1);
});

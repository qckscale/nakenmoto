import { createClient as createSanityClient } from "@sanity/client";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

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

interface SanityProduct {
  _id: string;
  slug: string;
  name: string;
}

// ---------------------------------------------------------------------------
// Core logic
// ---------------------------------------------------------------------------

async function scaffold(dryRun: boolean) {
  const sanity = getSanityClient();
  const supabase = getSupabaseClient();

  // 1. Fetch all products from Sanity
  console.log("Querying Sanity for products...");
  const sanityProducts: SanityProduct[] = await sanity.fetch(
    `*[_type == "product"]{ _id, "slug": slug.current, "name": name.sv }`
  );
  console.log(`  Found ${sanityProducts.length} products in Sanity`);

  // 2. Fetch all existing sanity_ids from Supabase (including inactive)
  console.log("\nQuerying Supabase for existing products...");
  const { data: existingRows, error } = await supabase
    .from("products")
    .select("sanity_id");

  if (error) throw new Error(`Supabase query failed: ${error.message}`);

  const existingIds = new Set((existingRows || []).map((r) => r.sanity_id));
  console.log(`  Found ${existingIds.size} existing rows in Supabase`);

  // 3. Diff: find products in Sanity not yet in Supabase
  const missing = sanityProducts.filter((p) => !existingIds.has(p._id));

  if (missing.length === 0) {
    console.log("\nAll Sanity products already have Supabase rows. Nothing to do.");
    return;
  }

  console.log(`\nProducts needing scaffold (${missing.length}):`);
  for (const p of missing) {
    console.log(`  + ${p._id} (${p.name || p.slug})`);
  }

  if (dryRun) {
    console.log(
      `\n[DRY RUN] Would create ${missing.length} product rows (active=false, price=0)`
    );
    return;
  }

  // 4. Insert skeleton rows
  const rows = missing.map((p) => ({
    sanity_id: p._id,
    price_sek: 0,
    price_eur: 0,
    active: false,
  }));

  const { error: insertError } = await supabase
    .from("products")
    .upsert(rows, { onConflict: "sanity_id", ignoreDuplicates: true });

  if (insertError) {
    throw new Error(`Supabase insert failed: ${insertError.message}`);
  }

  console.log(
    `\nCreated ${missing.length} product rows in Supabase (active=false, price=0)`
  );
  console.log(
    "Next: set pricing in Supabase dashboard, add variants, then set active=true."
  );
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`
Usage: npx tsx scripts/sanity-to-supabase.ts [options]

Finds products in Sanity that have no Supabase pricing row and creates
skeleton rows (price=0, active=false) so they can be priced and activated.

Options:
  --dry-run    Preview without writing to Supabase
  --help       Show this help message

Environment variables:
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

  const dryRun = args.includes("--dry-run");
  await scaffold(dryRun);
}

main().catch((err) => {
  console.error("Scaffold failed:", err);
  process.exit(1);
});

import { createInterface } from "node:readline/promises";
import { createClient as createSanityClient } from "@sanity/client";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "host.docker.internal"];

export interface Product {
  sanity_id: string;
  regular_price_ore: number | null;
  sale_price_ore: number | null;
  active: boolean;
  product_variants: { size: string }[];
}

export interface PriceRow {
  sanity_id: string;
  regular_price_ore: number | null;
  sale_price_ore: number | null;
}

export interface SanityProduct {
  _id: string;
  name: string | null;
  images: number | null;
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Set it in apps/web/.env.local`);
  return value;
}

/** Connects with the service role key, and always prints which database is used. */
export function connectDatabase() {
  const url = new URL(env("NEXT_PUBLIC_SUPABASE_URL"));
  const client = createSupabaseClient(url.href, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  const isLocal = LOCAL_HOSTS.includes(url.hostname);
  console.log(`Database: ${url.host}${isLocal ? " (local)" : " (NOT LOCAL)"}`);

  return {
    async products(): Promise<Product[]> {
      const products: Product[] = [];
      // The API cuts long answers without saying so. Read on until a page is empty.
      for (;;) {
        const { data, error } = await client
          .from("products")
          .select("sanity_id, regular_price_ore, sale_price_ore, active, product_variants(size)")
          .order("sanity_id")
          .range(products.length, products.length + 999);
        if (error) throw new Error(`Could not read products: ${error.message}`);
        if (data.length === 0) return products;
        products.push(...data);
      }
    },

    /** Adds inactive products without a price. Existing ones are left alone. */
    async addProducts(sanityIds: string[]): Promise<number> {
      const { data, error } = await client
        .from("products")
        .upsert(
          sanityIds.map((sanity_id) => ({ sanity_id, active: false })),
          { onConflict: "sanity_id", ignoreDuplicates: true }
        )
        .select("sanity_id");
      if (error) throw new Error(`Could not add products: ${error.message}`);
      return data.length;
    },

    async importPrices(rows: PriceRow[]): Promise<number> {
      const { data, error } = await client.rpc("import_prices", { rows });
      if (error) throw new Error(`Nothing was changed: ${error.message}`);
      return data;
    },

    /**
     * Asks before writing. On a local database `localOk` skips the question. On any other, a person
     * must type the name of the host, whatever the flags say.
     */
    async confirmWrite(question: string, localOk: boolean): Promise<boolean> {
      if (isLocal && localOk) return true;
      if (!process.stdin.isTTY) {
        throw new Error(
          isLocal
            ? "Nothing was changed: no terminal to ask in. Use --yes"
            : `Nothing was changed: writing to ${url.hostname} must be confirmed in a terminal`
        );
      }
      const readline = createInterface({ input: process.stdin, output: process.stdout });
      try {
        if (isLocal) return /^(y|yes|j|ja)$/i.test((await readline.question(`${question} [y/N] `)).trim());
        console.log(`${question} This is NOT a local database.`);
        return (await readline.question(`Type ${url.hostname} to go on: `)).trim() === url.hostname;
      } finally {
        readline.close();
      }
    },
  };
}

/** Published products. The dataset is public, so there is no token and no drafts. */
export function fetchSanityProducts(): Promise<SanityProduct[]> {
  return createSanityClient({
    projectId: env("NEXT_PUBLIC_SANITY_PROJECT_ID"),
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
    apiVersion: "2024-01-01",
    perspective: "published",
    useCdn: false,
  }).fetch(`*[_type == "product"]{ _id, "name": name.sv, "images": count(images) }`);
}

/** Runs a script: errors become one line and exit code 1. */
export function run(main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    console.error(`\n${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
